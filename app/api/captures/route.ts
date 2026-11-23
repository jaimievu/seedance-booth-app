import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { readFile } from 'fs/promises';
import path from 'path';
import { normalizeEvent } from '@/lib/event-assets';
import { eventParam } from '@/lib/event-filter';
import { appendCapture, listCaptures, updateCapture, CaptureStatus } from '@/lib/captures';
import { startGeneration } from '@/lib/generation';

export const runtime = 'nodejs';

const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), 'data');
const STORIES_FILE = path.join(DATA_DIR, 'booth-stories.json');

async function storyTitle(id: string): Promise<string | undefined> {
  try {
    const arr = JSON.parse(await readFile(STORIES_FILE, 'utf-8')) as Array<{ id: string; title: string }>;
    return arr.find((s) => s.id === id)?.title;
  } catch {
    return undefined;
  }
}

// GET /api/captures?event=&status=  → list (operator console)
export async function GET(req: NextRequest) {
  const status = (new URL(req.url).searchParams.get('status') as CaptureStatus | null) ?? undefined;
  const records = await listCaptures(eventParam(req), status || undefined);
  return NextResponse.json({ count: records.length, captures: records }, { headers: { 'Cache-Control': 'no-store' } });
}

// POST /api/captures  → guest submits selfie + details + chosen scenario
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'invalid JSON body' }, { status: 400 });
  }

  const photoUrl = typeof body.photoUrl === 'string' ? body.photoUrl.trim() : '';
  const photoKey = typeof body.photoKey === 'string' ? body.photoKey.trim() : undefined;
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
  const storyId = typeof body.storyId === 'string' ? body.storyId.trim() : '';
  const consent = body.consent === true;
  const event = normalizeEvent(body.event);

  if (!/^https?:\/\//.test(photoUrl)) return NextResponse.json({ error: 'photoUrl required' }, { status: 400 });
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: 'valid email required' }, { status: 400 });
  if (!storyId) return NextResponse.json({ error: 'please choose a scenario' }, { status: 400 });
  if (!consent) return NextResponse.json({ error: 'consent is required' }, { status: 400 });

  const id = randomUUID();
  await appendCapture({
    id,
    ts: Date.now(),
    event,
    photoUrl,
    photoKey,
    name,
    email,
    storyId,
    storyTitle: await storyTitle(storyId),
    consent,
    consentTs: Date.now(),
    status: 'pending',
  });

  // Auto-generate: every submitted form + portrait kicks off a video immediately
  // (no operator click). Fire-and-forget; failures mark the capture so the
  // operator sees them in the Guest Queue.
  startGeneration({ captureId: id, storyId, portraitUrl: photoUrl, email, customerName: name, event }).catch((e) => {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`[captures:${id}] auto-generate failed to start:`, msg);
    void updateCapture(id, { status: 'error', error: msg }).catch(() => {});
  });

  return NextResponse.json({ ok: true, id });
}
