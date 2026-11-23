import { NextRequest, NextResponse } from 'next/server';
import { listHistory } from '@/lib/story-history';
import { eventParam } from '@/lib/event-filter';

export const runtime = 'nodejs';

// The kiosk plays finished videos straight from their permanent TOS URLs (backed
// up at generation time), scoped to the event, in the operator-arranged order
// (the stored order). Hidden videos are excluded. No local disk cache is needed.
async function playlist(req: NextRequest) {
  const event = eventParam(req);
  const records = await listHistory(event);
  const videos = records
    .filter((r) => !r.hidden && /^https?:\/\//.test(r.videoUrl))
    .map((r) => ({ id: r.id, url: r.videoUrl, title: r.title || '', ts: r.ts }));
  return NextResponse.json({ ok: true, count: videos.length, videos }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(req: NextRequest) {
  return playlist(req);
}

// POST kept for parity with the original kiosk client (which "syncs" then plays);
// here it is the same read — there is nothing to download.
export async function POST(req: NextRequest) {
  return playlist(req);
}
