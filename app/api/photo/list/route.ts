import { NextRequest, NextResponse } from 'next/server';
import { EventName, DEFAULT_EVENT, isEventName } from '@/lib/event-assets';
import { tos, TOS_BUCKET, publicUrl } from '@/lib/tos';

export const runtime = 'nodejs';

const IMG_EXT_RE = /\.(jpe?g|png|webp|heic|heif)$/i;

function photoEvent(key: string): EventName {
  // key = photos/<event>/<date>/<uuid>.ext
  const seg = key.split('/')[1];
  return isEventName(seg) ? seg : DEFAULT_EVENT;
}

export async function GET(req: NextRequest) {
  const rawEvent = new URL(req.url).searchParams.get('event');
  const event: EventName | null = rawEvent == null ? null : isEventName(rawEvent) ? rawEvent : DEFAULT_EVENT;

  const photos: Array<{ key: string; url: string; lastModified: string }> = [];
  try {
    let token: string | undefined;
    for (let i = 0; i < 5; i++) {
      const res = await tos().listObjectsType2({
        bucket: TOS_BUCKET,
        prefix: 'photos/',
        maxKeys: 1000,
        continuationToken: token,
      });
      for (const c of res.data.Contents ?? []) {
        const key = c.Key ?? '';
        if (!key || !IMG_EXT_RE.test(key)) continue;
        if (event && photoEvent(key) !== event) continue;
        photos.push({ key, url: publicUrl(key), lastModified: c.LastModified ?? '' });
      }
      if (!res.data.IsTruncated) break;
      token = res.data.NextContinuationToken ?? undefined;
      if (!token) break;
    }
  } catch (e) {
    return NextResponse.json({ error: `TOS list failed: ${e instanceof Error ? e.message : String(e)}` }, { status: 502 });
  }

  photos.sort((a, b) => (b.lastModified || '').localeCompare(a.lastModified || ''));
  return NextResponse.json({ count: photos.length, photos }, { headers: { 'Cache-Control': 'no-store' } });
}
