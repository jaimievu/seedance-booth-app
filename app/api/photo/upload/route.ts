import { NextRequest, NextResponse } from 'next/server';
import { normalizeEvent } from '@/lib/event-assets';
import { putObjectAtKey, extForType } from '@/lib/tos';
import { randomUUID } from 'crypto';

export const runtime = 'nodejs';

const MAX_BYTES = 15 * 1024 * 1024;
const ALLOWED = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);

function todayPrefix(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export async function POST(req: NextRequest) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: 'invalid multipart body' }, { status: 400 });
  }

  const file = form.get('file');
  if (!(file instanceof File)) return NextResponse.json({ error: 'file field is required' }, { status: 400 });

  const type = (file.type || '').toLowerCase();
  if (!ALLOWED.has(type)) return NextResponse.json({ error: `unsupported type: ${type || '(none)'}` }, { status: 415 });
  if (file.size <= 0) return NextResponse.json({ error: 'empty file' }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: `file too large (max ${MAX_BYTES} bytes)` }, { status: 413 });

  const event = normalizeEvent(form.get('event'));
  const key = `photos/${event}/${todayPrefix()}/${randomUUID()}.${extForType(type)}`;
  const buf = Buffer.from(await file.arrayBuffer());

  try {
    const { url } = await putObjectAtKey(key, buf, type);
    return NextResponse.json({ ok: true, key, url, size: file.size, type });
  } catch (e) {
    return NextResponse.json({ error: `TOS upload failed: ${e instanceof Error ? e.message : String(e)}` }, { status: 502 });
  }
}
