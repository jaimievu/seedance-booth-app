import type { NextRequest } from 'next/server';
import { EventName, isEventName, normalizeEvent } from './event-assets';

// Read an ?event= query param. Returns null when absent (caller decides whether
// null means "all events" or "default event").
export function eventParam(req: NextRequest): EventName | null {
  const raw = new URL(req.url).searchParams.get('event');
  if (raw == null) return null;
  return isEventName(raw) ? raw : normalizeEvent(raw);
}

// Filter a list of event-tagged records down to one event. Records with a
// missing/legacy event tag are treated as the DEFAULT_EVENT (see normalizeEvent).
// A null event returns the list unchanged (unscoped).
export function scopeToEvent<T extends { event?: unknown }>(records: T[], event: EventName | null): T[] {
  if (!event) return records;
  return records.filter((r) => normalizeEvent(r.event) === event);
}
