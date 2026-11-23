import { NextRequest, NextResponse } from 'next/server';
import { listJobs } from '@/lib/booth-jobs';
import { isEventName } from '@/lib/event-assets';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const raw = new URL(req.url).searchParams.get('event');
  const event = raw && isEventName(raw) ? raw : undefined;
  return NextResponse.json({ jobs: listJobs(event ? { event } : undefined) }, { headers: { 'Cache-Control': 'no-store' } });
}
