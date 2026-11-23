import { NextRequest, NextResponse } from 'next/server';
import { readEventName, writeEventName } from '@/lib/event-config';
import { normalizeEvent, EVENT_OPTIONS } from '@/lib/event-assets';

export const runtime = 'nodejs';

export async function GET() {
  const event = await readEventName();
  return NextResponse.json({ event, options: EVENT_OPTIONS });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { event?: unknown };
    const event = normalizeEvent(body.event);
    await writeEventName(event);
    return NextResponse.json({ ok: true, event });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
