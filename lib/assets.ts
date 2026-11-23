// ModelArk Asset Library ("Private Virtual Library") helper.
//
// WHY THIS EXISTS: Seedance 2.5 hard-blocks real human faces in reference
// images (InputImageSensitiveContentDetected.PrivacyInformation) and it is NOT
// bypassable with a force flag. The ONLY working path is to register the face
// in the account's Asset Library and reference it in the generation call as
// `asset://<asset-id>`. Passing the same face as a plain/signed TOS URL does
// NOT clear the filter — the check is content-based. So every portrait AND
// every scene-reference image the booth uses is registered here first, and the
// generator is handed asset:// handles, never raw URLs.
//
// Registration flow: bytes -> upload to our TOS bucket (public-read) -> public
// URL -> CreateAsset(URL) (BytePlus fetches & stores it) -> asset id.

import { readFile, writeFile, mkdir } from 'fs/promises';
import path from 'path';
import { byteplusCall } from './byteplus-signer';

export type AssetType = 'Image' | 'Video' | 'Audio';

export interface AssetRecord {
  id: string; // asset-...  (reference as asset://<id>)
  name: string;
  url: string; // signed TOS URL from the library (12h) — for thumbnails only
  assetType: AssetType;
  groupId: string;
  status: string;
  createTime: string;
}

const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), 'data');
const GROUP_CACHE = path.join(DATA_DIR, 'asset-group.json');
const GROUP_NAME = process.env.BYTEPLUS_ASSET_GROUP_NAME || 'seedance-booth';

// ── Group resolution (cached so we don't re-create/re-list every request) ────
let _groupId: string | null = null;

async function readCachedGroupId(): Promise<string | null> {
  try {
    const parsed = JSON.parse(await readFile(GROUP_CACHE, 'utf-8')) as { id?: string; name?: string };
    if (parsed?.id && parsed.name === GROUP_NAME) return parsed.id;
  } catch {
    /* no cache yet */
  }
  return null;
}

async function writeCachedGroupId(id: string): Promise<void> {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(GROUP_CACHE, JSON.stringify({ id, name: GROUP_NAME }, null, 2), 'utf-8');
}

/** Resolve the booth's asset group id, creating it once if needed. */
export async function ensureGroup(): Promise<string> {
  if (_groupId) return _groupId;

  const cached = await readCachedGroupId();
  if (cached) {
    _groupId = cached;
    return cached;
  }

  // Look for an existing group with our name.
  const list = await byteplusCall('ListAssetGroups', {
    Filter: { GroupType: 'AIGC' },
    PageNumber: 1,
    PageSize: 100,
  });
  const items = (list.Result?.Items as Array<Record<string, unknown>>) || [];
  const found = items.find((g) => g.Name === GROUP_NAME);
  if (found?.Id) {
    _groupId = found.Id as string;
    await writeCachedGroupId(_groupId);
    return _groupId;
  }

  // Create it.
  const created = await byteplusCall('CreateAssetGroup', { Name: GROUP_NAME, Description: 'Seedance Booth faces & scene refs' });
  const id = created.Result?.Id as string | undefined;
  if (!id) throw new Error('CreateAssetGroup returned no Id');
  _groupId = id;
  await writeCachedGroupId(id);
  return id;
}

/** Register a public image URL as a library asset. Returns the asset id. */
export async function createAssetFromUrl(name: string, url: string, assetType: AssetType = 'Image'): Promise<string> {
  const groupId = await ensureGroup();
  const res = await byteplusCall('CreateAsset', { GroupId: groupId, Name: name.slice(0, 120), AssetType: assetType, URL: url });
  const id = res.Result?.Id as string | undefined;
  if (!id) throw new Error('CreateAsset returned no Id');
  return id;
}

/** List assets in the booth group (newest first). */
export async function listAssets(pageSize = 100): Promise<AssetRecord[]> {
  const groupId = await ensureGroup();
  const res = await byteplusCall('ListAssets', {
    Filter: { GroupType: 'AIGC', GroupId: groupId },
    PageNumber: 1,
    PageSize: pageSize,
  });
  const items = (res.Result?.Items as Array<Record<string, unknown>>) || [];
  const out = items.map((a) => ({
    id: a.Id as string,
    name: (a.Name as string) || '',
    url: (a.URL as string) || '',
    assetType: (a.AssetType as AssetType) || 'Image',
    groupId: (a.GroupId as string) || groupId,
    status: (a.Status as string) || '',
    createTime: (a.CreateTime as string) || '',
  }));
  out.sort((x, y) => (y.createTime || '').localeCompare(x.createTime || ''));
  return out;
}

/** Fetch a single asset (fresh signed URL for thumbnails). */
export async function getAsset(id: string): Promise<AssetRecord> {
  const res = await byteplusCall('GetAsset', { Id: id });
  const a = (res.Result as Record<string, unknown>) || {};
  if (!a.Id) throw new Error(`Asset not found: ${id}`);
  return {
    id: a.Id as string,
    name: (a.Name as string) || '',
    url: (a.URL as string) || '',
    assetType: (a.AssetType as AssetType) || 'Image',
    groupId: (a.GroupId as string) || '',
    status: (a.Status as string) || '',
    createTime: (a.CreateTime as string) || '',
  };
}

export async function deleteAsset(id: string): Promise<void> {
  await byteplusCall('DeleteAsset', { Id: id });
}

/**
 * Wait until a freshly-created asset has finished processing and is usable in
 * generation. CreateAsset returns an Id immediately, but BytePlus fetches and
 * processes the image asynchronously — using it before it is "Active" fails the
 * generation call with "The asset is still processing and is not available yet".
 */
export async function waitForAssetReady(
  id: string,
  opts: { timeoutMs?: number; pollMs?: number; onProgress?: (s: string) => void } = {},
): Promise<void> {
  const timeoutMs = opts.timeoutMs ?? 120_000;
  const pollMs = opts.pollMs ?? 4_000;
  const deadline = Date.now() + timeoutMs;
  let attempt = 0;
  while (Date.now() < deadline) {
    attempt++;
    try {
      const a = await getAsset(id);
      const status = (a.status || '').toLowerCase();
      if (status === 'active' || status === 'ready' || status === 'success' || status === 'succeeded') return;
      if (status === 'failed' || status === 'error') throw new Error(`asset ${id} processing failed (status=${a.status})`);
      opts.onProgress?.(`preparing portrait… (${status || 'processing'})`);
    } catch (e) {
      // Transient read errors (e.g. not yet queryable) — keep polling.
      opts.onProgress?.(`preparing portrait… (${attempt})`);
    }
    await new Promise((r) => setTimeout(r, pollMs));
  }
  // Fell through — proceed anyway; the generation call will surface a clear error if still not ready.
}

// asset://<id> is what the generator passes to Seedance. Accepts a bare id or
// an already-prefixed handle.
export function assetRef(id: string): string {
  return id.startsWith('asset://') ? id : `asset://${id}`;
}
