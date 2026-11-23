import { NextRequest, NextResponse } from 'next/server';
import { sendVideoReadyEmail } from '@/lib/email';
import { markDelivered } from '@/lib/story-history';
import { normalizeEvent } from '@/lib/event-assets';

export const runtime = 'nodejs';

// Manual (re)send from the operator console.
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { id?: string; email?: string; videoUrl?: string; event?: unknown };
    const email = (body.email || '').trim();
    const videoUrl = (body.videoUrl || '').trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: 'valid email required' }, { status: 400 });
    if (!/^https?:\/\//.test(videoUrl)) return NextResponse.json({ error: 'videoUrl required' }, { status: 400 });
    await sendVideoReadyEmail(email, videoUrl, normalizeEvent(body.event));
    if (body.id) await markDelivered(body.id).catch(() => {});
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
