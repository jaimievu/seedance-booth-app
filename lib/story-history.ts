// Guest video history — one flat JSON file. Contains guest PII (email, name),
// so it is gitignored. The kiosk playlist and the operator's Generated Videos
// list both read from here.
import { readFile, writeFile, mkdir } from 'fs/promises';
import path from 'path';
import { EventName, normalizeEvent } from './event-assets';

const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), 'data');
const HISTORY_FILE = path.join(DATA_DIR, 'story-history.json');

export interface HistoryRecord {
  id: string;
  ts: number;
  videoUrl: string;
  title?: string;
  storyId?: string;
  email?: string;
  customerName?: string;
  companyName?: string;
  event: EventName;
  delivered?: boolean;
  hidden?: boolean; // removed from the big-screen feed (kept for delivery/audit)
}

export async function readHistory(): Promise<HistoryRecord[]> {
  try {
    const parsed = JSON.parse(await readFile(HISTORY_FILE, 'utf-8'));
    return Array.isArray(parsed) ? (parsed as HistoryRecord[]) : [];
  } catch {
    return [];
  }
}

async function writeHistory(records: HistoryRecord[]): Promise<void> {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(HISTORY_FILE, JSON.stringify(records, null, 2), 'utf-8');
}

export async function appendHistory(record: Omit<HistoryRecord, 'event'> & { event?: unknown }): Promise<void> {
  const records = await readHistory();
  records.unshift({ ...record, event: normalizeEvent(record.event) });
  await writeHistory(records.slice(0, 2000));
}

export async function markDelivered(id: string): Promise<void> {
  const records = await readHistory();
  const idx = records.findIndex((r) => r.id === id);
  if (idx >= 0) {
    records[idx].delivered = true;
    await writeHistory(records);
  }
}

export async function listHistory(event: EventName | null): Promise<HistoryRecord[]> {
  const records = await readHistory();
  if (!event) return records;
  return records.filter((r) => normalizeEvent(r.event) === event);
}

// Hide/show a video on the big screen (reversible). Keeps the record so the
// guest's email delivery and audit trail are preserved.
export async function setHidden(id: string, hidden: boolean): Promise<void> {
  const records = await readHistory();
  const r = records.find((x) => x.id === id);
  if (r && r.hidden !== hidden) {
    r.hidden = hidden;
    await writeHistory(records);
  }
}

// Permanently drop a record.
export async function deleteRecord(id: string): Promise<void> {
  const records = await readHistory();
  const next = records.filter((x) => x.id !== id);
  if (next.length !== records.length) await writeHistory(next);
}

// Reorder the records of one event to match `orderedIds`. Records of other
// events keep their positions; any event record missing from the list is kept
// at the end of that event's run. The stored order is the big-screen play order.
export async function reorderWithinEvent(event: EventName, orderedIds: string[]): Promise<void> {
  const ev = normalizeEvent(event);
  const records = await readHistory();
  const isEvt = (r: HistoryRecord) => normalizeEvent(r.event) === ev;
  const byId = new Map(records.filter(isEvt).map((r) => [r.id, r] as const));
  const ordered: HistoryRecord[] = [];
  const seen = new Set<string>();
  for (const id of orderedIds) {
    const r = byId.get(id);
    if (r && !seen.has(id)) {
      ordered.push(r);
      seen.add(id);
    }
  }
  for (const r of records) if (isEvt(r) && !seen.has(r.id)) ordered.push(r); // safety: keep any omitted
  let k = 0;
  const next = records.map((r) => (isEvt(r) ? ordered[k++] : r));
  await writeHistory(next);
}
