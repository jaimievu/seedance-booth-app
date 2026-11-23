import { TosClient, ACLType } from '@volcengine/tos-sdk';
import { randomUUID } from 'crypto';

// Single TOS bucket for the whole booth. Prefixes:
//   photos/<event>/<date>/<uuid>.<ext>   guest portraits (public-read)
//   assets/<uuid>.<ext>                  source images CreateAsset fetches (public-read)
//   videos/<uuid>.mp4                    finished videos (public-read)
export const TOS_BUCKET = process.env.TOS_BUCKET || 'seedance-booth-tos';
export const TOS_REGION = process.env.TOS_REGION || 'ap-southeast-1';
export const TOS_ENDPOINT = process.env.TOS_ENDPOINT || 'tos-ap-southeast-1.bytepluses.com';

let _client: TosClient | null = null;

export function tos(): TosClient {
  if (_client) return _client;
  const accessKeyId = process.env.TOS_ACCESS_KEY;
  const accessKeySecret = process.env.TOS_SECRET_KEY;
  // Optional STS session token — required when the AK/SK are temporary
  // (AKTP…) credentials rather than a permanent pair.
  const stsToken = process.env.TOS_SESSION_TOKEN || process.env.VOLCENGINE_SESSION_TOKEN;
  if (!accessKeyId || !accessKeySecret) {
    throw new Error('TOS_ACCESS_KEY / TOS_SECRET_KEY not configured');
  }
  _client = new TosClient({
    accessKeyId,
    accessKeySecret,
    region: TOS_REGION,
    endpoint: TOS_ENDPOINT,
    ...(stsToken ? { stsToken } : {}),
  });
  return _client;
}

// Virtual-hosted public URL for a key. CreateAsset must be able to GET this.
export function publicUrl(key: string): string {
  const base = (process.env.TOS_PUBLIC_BASE_URL || `https://${TOS_BUCKET}.${TOS_ENDPOINT}`).replace(/\/+$/, '');
  const encoded = key.split('/').map(encodeURIComponent).join('/');
  return `${base}/${encoded}`;
}

const EXT_BY_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'video/mp4': 'mp4',
};

export function extForType(type: string): string {
  return EXT_BY_TYPE[type.toLowerCase()] || 'bin';
}

// Upload bytes public-read and return { key, url }.
// `contentDisposition` (e.g. 'attachment; filename="..."') makes the public URL
// download rather than play inline when opened in a browser — used for videos so
// guests get a real "save" instead of an in-page player.
export async function putObject(
  prefix: string,
  body: Buffer,
  contentType: string,
  contentDisposition?: string,
): Promise<{ key: string; url: string }> {
  const ext = extForType(contentType);
  const key = `${prefix.replace(/\/+$/, '')}/${randomUUID()}.${ext}`;
  await tos().putObject({
    bucket: TOS_BUCKET,
    key,
    body,
    contentType,
    // public-read so CreateAsset (asset library) and the kiosk can fetch it.
    acl: ACLType.ACLPublicRead,
    ...(contentDisposition ? { contentDisposition } : {}),
  });
  return { key, url: publicUrl(key) };
}

// Upload at an explicit key (used for the event-partitioned photo prefix).
export async function putObjectAtKey(key: string, body: Buffer, contentType: string): Promise<{ key: string; url: string }> {
  await tos().putObject({
    bucket: TOS_BUCKET,
    key,
    body,
    contentType,
    acl: ACLType.ACLPublicRead,
  });
  return { key, url: publicUrl(key) };
}

// Download a remote video and back it up into the booth bucket under videos/.
export async function backupVideoToTos(sourceUrl: string): Promise<string> {
  const MAX_RETRIES = 3;
  let buf: Buffer | null = null;
  for (let i = 0; i < MAX_RETRIES; i++) {
    const res = await fetch(sourceUrl, { signal: AbortSignal.timeout(180_000) });
    if (res.ok) {
      buf = Buffer.from(await res.arrayBuffer());
      break;
    }
    if (i < MAX_RETRIES - 1) await new Promise((r) => setTimeout(r, 5_000));
    else throw new Error(`Download failed after ${MAX_RETRIES} attempts: ${res.status}`);
  }
  if (!buf) throw new Error('download produced no bytes');
  // Tag with a download header so the emailed link saves the file instead of
  // only playing it inline (lets phone users "Save Video").
  const { url } = await putObject('videos', buf, 'video/mp4', 'attachment; filename="my-seedance-video.mp4"');
  return url;
}

// List finished videos in the bucket under videos/ (kiosk fallback listing).
export async function listVideoKeys(): Promise<Array<{ key: string; lastModified: string; size: number }>> {
  const out: Array<{ key: string; lastModified: string; size: number }> = [];
  const res = await tos().listObjectsType2({ bucket: TOS_BUCKET, prefix: 'videos/', maxKeys: 1000 });
  for (const c of res.data.Contents ?? []) {
    if (!c.Key || !/\.(mp4|mov|webm)$/i.test(c.Key)) continue;
    out.push({ key: c.Key, lastModified: c.LastModified ?? '', size: c.Size ?? 0 });
  }
  return out;
}
