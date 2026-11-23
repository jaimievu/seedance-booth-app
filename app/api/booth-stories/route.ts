import { NextRequest, NextResponse } from 'next/server';
import { readFile, writeFile, mkdir } from 'fs/promises';
import path from 'path';
import { EventName, normalizeEvent } from '@/lib/event-assets';
import { eventParam, scopeToEvent } from '@/lib/event-filter';

export const runtime = 'nodejs';

const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'booth-stories.json');

// A template is now ONE 30s Seedance 2.5 prompt (no scene1/scene2 split, no
// stitching). Scene-background references are asset://<id> handles registered in
// the Asset Library; the guest portrait is added at generation time.
export interface BoothStory {
  id: string;
  title: string;
  prompt: string; // full single-call 30s script
  sceneAssetIds: string[]; // asset ids for scene/background refs (not the portrait)
  themeImage?: string; // cover shown in the picker (public URL)
  synopsis?: string; // one-line summary shown to guests
  resolution?: string; // per-story override: "720p" | "1080p" (falls back to env)
  ratio?: string; // per-story override: "9:16" | "16:9" | …
  duration?: number; // per-story override in seconds
  event?: EventName;
  ts: number;
}

async function readStories(): Promise<BoothStory[]> {
  try {
    const parsed = JSON.parse(await readFile(DATA_FILE, 'utf-8'));
    return Array.isArray(parsed) ? (parsed as BoothStory[]) : [];
  } catch {
    return [];
  }
}

async function writeStories(records: BoothStory[]): Promise<void> {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(DATA_FILE, JSON.stringify(records, null, 2), 'utf-8');
}

export async function GET(req: NextRequest) {
  const records = await readStories();
  return NextResponse.json(scopeToEvent(records, eventParam(req)));
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<BoothStory>;
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) return NextResponse.json({ error: 'title is required' }, { status: 400 });

    const prompt = typeof body.prompt === 'string' ? body.prompt : '';
    const sceneAssetIds = Array.isArray(body.sceneAssetIds)
      ? body.sceneAssetIds.filter((x): x is string => typeof x === 'string' && x.length > 0).slice(0, 7)
      : [];
    const themeImage = typeof body.themeImage === 'string' ? body.themeImage : undefined;
    const event = normalizeEvent(body.event ?? new URL(req.url).searchParams.get('event'));
    const ts = Date.now();
    const id = body.id && typeof body.id === 'string' ? body.id : `story-${ts}`;

    const records = await readStories();
    const idx = records.findIndex((r) => r.id === id);
    const synopsis =
      typeof body.synopsis === 'string' ? body.synopsis.trim().slice(0, 200) : idx >= 0 ? records[idx].synopsis : undefined;

    const allowedRes = ['480p', '720p', '1080p'];
    const resolution = typeof body.resolution === 'string' && allowedRes.includes(body.resolution) ? body.resolution : undefined;
    const ratio = typeof body.ratio === 'string' ? body.ratio : undefined;
    const duration = typeof body.duration === 'number' && body.duration > 0 ? Math.round(body.duration) : undefined;

    const record: BoothStory = {
      id,
      title: title.slice(0, 200),
      prompt,
      sceneAssetIds,
      event,
      ts,
      ...(themeImage !== undefined ? { themeImage } : {}),
      ...(synopsis ? { synopsis } : {}),
      ...(resolution ? { resolution } : {}),
      ...(ratio ? { ratio } : {}),
      ...(duration ? { duration } : {}),
    };

    if (idx >= 0) records[idx] = record;
    else records.unshift(record);
    await writeStories(records);
    return NextResponse.json({ ok: true, record, total: records.length });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id query param required' }, { status: 400 });
  const records = await readStories();
  await writeStories(records.filter((r) => r.id !== id));
  return NextResponse.json({ ok: true });
}
