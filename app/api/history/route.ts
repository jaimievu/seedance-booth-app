import { NextRequest, NextResponse } from 'next/server';
import { listHistory, setHidden, deleteRecord, reorderWithinEvent } from '@/lib/story-history';
import { eventParam } from '@/lib/event-filter';
import { normalizeEvent } from '@/lib/event-assets';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const records = await listHistory(eventParam(req));
  return NextResponse.json({ count: records.length, records }, { headers: { 'Cache-Control': 'no-store' } });
}

// Manage the big-screen feed: hide/show, permanently delete, or reorder.
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'invalid JSON body' }, { status: 400 });
  }
  const action = body.action;
  const id = typeof body.id === 'string' ? body.id : '';
  try {
    if (action === 'hide' || action === 'show') {
      if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });
      await setHidden(id, action === 'hide');
    } else if (action === 'delete') {
      if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });
      await deleteRecord(id);
    } else if (action === 'reorder') {
      const orderedIds = Array.isArray(body.orderedIds) ? (body.orderedIds as unknown[]).filter((x): x is string => typeof x === 'string') : [];
      await reorderWithinEvent(normalizeEvent(body.event), orderedIds);
    } else {
      return NextResponse.json({ error: 'unknown action' }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
