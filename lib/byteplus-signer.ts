import crypto from 'crypto';

// Volcengine / BytePlus Signature V4 (AWS SigV4-style) for the ModelArk Asset
// Library API. Ported to TypeScript so the app needs no Python at runtime.
//
// All actions POST to `/?Action=<Action>&Version=<Version>`; everything else
// goes in the JSON body. Credentials come from env (never hardcode):
//   BYTEPLUS_ACCESS_KEY / BYTEPLUS_SECRET_KEY  (pass SK VERBATIM — never decode)
//   BYTEPLUS_ASSET_HOST, BYTEPLUS_REGION, BYTEPLUS_SERVICE, BYTEPLUS_VERSION

const HOST = process.env.BYTEPLUS_ASSET_HOST || 'ark.ap-southeast-1.byteplusapi.com';
const REGION = process.env.BYTEPLUS_REGION || 'ap-southeast-1';
const SERVICE = process.env.BYTEPLUS_SERVICE || 'ark';
const VERSION = process.env.BYTEPLUS_VERSION || '2024-01-01';

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmac(key: Buffer | string, msg: string): Buffer {
  return crypto.createHmac('sha256', key).update(msg, 'utf8').digest();
}

function signingKey(secret: string, date: string): Buffer {
  const kDate = hmac(secret, date);
  const kRegion = hmac(kDate, REGION);
  const kService = hmac(kRegion, SERVICE);
  return hmac(kService, 'request');
}

// x-date is compact ISO: YYYYMMDDTHHMMSSZ
function amzDate(): { xDate: string; shortDate: string } {
  const now = new Date();
  const xDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return { xDate, shortDate: xDate.slice(0, 8) };
}

export interface ByteplusResult {
  Result?: Record<string, unknown>;
  ResponseMetadata?: {
    RequestId?: string;
    Error?: { Code?: string; Message?: string };
  };
}

/**
 * Call a BytePlus Asset Library action with SigV4 auth. Throws on a structured
 * API error (surfacing Code + Message + RequestId for support).
 */
export async function byteplusCall(action: string, body: Record<string, unknown> | null = null): Promise<ByteplusResult> {
  const ak = process.env.BYTEPLUS_ACCESS_KEY;
  const sk = process.env.BYTEPLUS_SECRET_KEY;
  // Optional STS session token (temporary AKTP… credentials). When present it
  // must be sent as X-Security-Token AND covered by the signature.
  const sessionToken = process.env.BYTEPLUS_SESSION_TOKEN || process.env.VOLCENGINE_SESSION_TOKEN;
  if (!ak || !sk) throw new Error('BYTEPLUS_ACCESS_KEY / BYTEPLUS_SECRET_KEY not configured');

  const payload = body ? JSON.stringify(body) : '';
  const bodyHash = sha256Hex(payload);
  const { xDate, shortDate } = amzDate();

  // Query string — Action and Version, sorted.
  const query = `Action=${encodeURIComponent(action)}&Version=${encodeURIComponent(VERSION)}`
    .split('&')
    .sort()
    .join('&');

  // Canonical headers must be alphabetically ordered. x-security-token sorts
  // after x-date, so it goes last when present.
  const signedHeaders = sessionToken
    ? 'content-type;host;x-content-sha256;x-date;x-security-token'
    : 'content-type;host;x-content-sha256;x-date';
  const canonicalHeaders =
    `content-type:application/json\n` +
    `host:${HOST}\n` +
    `x-content-sha256:${bodyHash}\n` +
    `x-date:${xDate}\n` +
    (sessionToken ? `x-security-token:${sessionToken}\n` : '');

  const canonicalRequest = ['POST', '/', query, canonicalHeaders, signedHeaders, bodyHash].join('\n');

  const scope = `${shortDate}/${REGION}/${SERVICE}/request`;
  const stringToSign = ['HMAC-SHA256', xDate, scope, sha256Hex(canonicalRequest)].join('\n');

  const signature = crypto.createHmac('sha256', signingKey(sk, shortDate)).update(stringToSign, 'utf8').digest('hex');

  const authorization =
    `HMAC-SHA256 Credential=${ak}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(`https://${HOST}/?${query}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Host: HOST,
      'X-Content-Sha256': bodyHash,
      'X-Date': xDate,
      ...(sessionToken ? { 'X-Security-Token': sessionToken } : {}),
      Authorization: authorization,
    },
    body: payload,
    cache: 'no-store',
  });

  const text = await res.text();
  let data: ByteplusResult;
  try {
    data = JSON.parse(text) as ByteplusResult;
  } catch {
    throw new Error(`BytePlus ${action}: non-JSON response (HTTP ${res.status}): ${text.slice(0, 300)}`);
  }

  const err = data?.ResponseMetadata?.Error;
  if (err && (err.Code || err.Message)) {
    const reqId = data.ResponseMetadata?.RequestId || 'n/a';
    throw new Error(`BytePlus ${action} failed: ${err.Code || 'Error'}: ${err.Message || ''} (RequestId=${reqId})`);
  }
  if (!res.ok) {
    throw new Error(`BytePlus ${action}: HTTP ${res.status}: ${text.slice(0, 300)}`);
  }
  return data;
}
