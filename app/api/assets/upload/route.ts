import { NextRequest, NextResponse } from 'next/server';
import { putObject } from '@/lib/tos';
import { createAssetFromUrl, AssetType } from '@/lib/assets';

export const runtime = 'nodejs';

const MAX_BYTES = 15 * 1024 * 1024;
const ALLOWED = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

// Register an image into the Asset Library so it can be referenced as
// asset://<id> at generation time (the only way real faces clear the filter).
// Two input modes:
//   1. multipart file upload (portrait captured/selected), OR
//   2. JSON { url, name } to register an already-public image (e.g. a TOS photo
//      the guest uploaded on /photo).
export async function POST(req: NextRequest) {
  const contentType = req.headers.get('content-type') || '';

  try {
    if (contentType.includes('application/json')) {
      const body = (await req.json()) as { url?: string; name?: string; assetType?: AssetType };
      const url = (body.url || '').trim();
      if (!/^https?:\/\//.test(url)) return NextResponse.json({ error: 'url must be a public http(s) URL' }, { status: 400 });
      const name = (body.name || 'ref').slice(0, 120);
      const id = await createAssetFromUrl(name, url, body.assetType || 'Image');
      return NextResponse.json({ ok: true, assetId: id, ref: `asset://${id}`, name, sourceUrl: url });
    }

    const form = await req.formData();
    const file = form.get('file');
    if (!(file instanceof File)) return NextResponse.json({ error: 'file field is required' }, { status: 400 });
    const type = (file.type || '').toLowerCase();
    if (!ALLOWED.has(type)) return NextResponse.json({ error: `unsupported type: ${type || '(none)'}` }, { status: 415 });
    if (file.size <= 0 || file.size > MAX_BYTES) return NextResponse.json({ error: 'bad file size' }, { status: 413 });

    const name = (typeof form.get('name') === 'string' ? (form.get('name') as string) : file.name || 'ref').slice(0, 120);
    const buf = Buffer.from(await file.arrayBuffer());
    // 1) upload public-read so BytePlus can fetch it, 2) register as an asset.
    const { url } = await putObject('assets', buf, type);
    const id = await createAssetFromUrl(name, url, 'Image');
    return NextResponse.json({ ok: true, assetId: id, ref: `asset://${id}`, name, sourceUrl: url });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
