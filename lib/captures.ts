// Guest self-serve captures. On the iPad, a guest takes a selfie, enters their
// name/email, consents, and picks a scenario. That produces a "capture" record
// the operator later turns into a generation with one tap. Flat JSON; contains
// guest PII (email, name) + a consent record, so it is gitignored.
import { readFile, writeFile, mkdir } from 'fs/promises';
import path from 'path';
import { EventName, normalizeEvent } from './event-assets';

const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), 'data');
const FILE = path.join(DATA_DIR, 'captures.json');

export type CaptureStatus = 'pending' | 'generating' | 'done' | 'error';

export interface Capture {
  id: string;
  ts: number;
  event: EventName;
  photoUrl: string;
  photoKey?: string;
  name?: string;
  email: string;
  storyId: string;
  storyTitle?: string;
  consent: boolean;
  consentTs?: number;
  status: CaptureStatus;
  jobId?: string;
  startedAt?: number; // ms — when generation began (status → generating)
  doneAt?: number; // ms — when the video finished (status → done)
  videoUrl?: string;
  error?: string;
  note?: string; // transient operator notification (e.g. auto-retry reason)
}

export async function readCaptures(): Promise<Capture[]> {
  try {
    const parsed = JSON.parse(await readFile(FILE, 'utf-8'));
    return Array.isArray(parsed) ? (parsed as Capture[]) : [];
  } catch {
    return [];
  }
}

async function writeCaptures(records: Capture[]): Promise<void> {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(FILE, JSON.stringify(records, null, 2), 'utf-8');
}

export async function appendCapture(rec: Omit<Capture, 'event'> & { event?: unknown }): Promise<void> {
  const records = await readCaptures();
  records.unshift({ ...rec, event: normalizeEvent(rec.event) });
  await writeCaptures(records.slice(0, 5000));
}

export async function listCaptures(event: EventName | null, status?: CaptureStatus): Promise<Capture[]> {
  let records = await readCaptures();
  if (event) records = records.filter((r) => normalizeEvent(r.event) === event);
  if (status) records = records.filter((r) => r.status === status);
  return records;
}

export async function getCapture(id: string): Promise<Capture | undefined> {
  return (await readCaptures()).find((r) => r.id === id);
}

export async function updateCapture(id: string, patch: Partial<Capture>): Promise<void> {
  const records = await readCaptures();
  const idx = records.findIndex((r) => r.id === id);
  if (idx >= 0) {
    records[idx] = { ...records[idx], ...patch };
    await writeCaptures(records);
  }
}
