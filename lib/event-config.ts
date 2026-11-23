// Server-side persistence for the active booth event. A single small JSON file
// is the one source of truth read at request/generation/email time, so an
// operator's change takes effect immediately for everything generated after.
import { readFile, writeFile, mkdir } from 'fs/promises';
import path from 'path';
import { EventName, EventAssets, DEFAULT_EVENT, EVENT_ASSETS, normalizeEvent } from './event-assets';

const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'event-config.json');

export async function readEventName(): Promise<EventName> {
  try {
    const text = await readFile(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(text) as { event?: unknown };
    return normalizeEvent(parsed.event);
  } catch {
    return DEFAULT_EVENT;
  }
}

export async function writeEventName(event: EventName): Promise<void> {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(DATA_FILE, JSON.stringify({ event }, null, 2), 'utf-8');
}

export async function readEventAssets(): Promise<EventAssets> {
  return EVENT_ASSETS[await readEventName()];
}
