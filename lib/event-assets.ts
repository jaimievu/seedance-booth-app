// Shared event definitions for the Seedance Booth workspace.
//
// One deployment can serve several events at once. The operator picks the
// active event on /seedancebooth; that choice does two things:
//   1. Branding — the workspace banner, the end-card poster, and the guest
//      completion-email banner switch per event.
//   2. Data isolation — booth stories, guest photos, generated videos, and the
//      kiosk playlist are all partitioned by event id, so each event only sees
//      its own content.
//
// This module is client-safe (no fs) so the operator UI, guest /photo page, the
// kiosk route, and the server-side config helper (event-config.ts) can all
// import it. The active selection is persisted server-side — see event-config.ts.
//
// EDIT ME: replace these four placeholder events with your real events. The ids
// are used as TOS key prefixes and in stored records, so keep them stable once
// you have generated data under them.

export type EventName = 'demo-event' | 'summit' | 'roadshow' | 'expo';

export const DEFAULT_EVENT: EventName = 'demo-event';

export interface EventAssets {
  label: string; // human label shown in the selector
  banner: string; // workspace banner (transparent PNG works best)
  poster: string; // end-card / hero poster for this event
  email: string; // banner image in the guest completion email
}

// Point these at your own images (host them on TOS or any public CDN).
const BASE = process.env.NEXT_PUBLIC_ASSET_BASE || 'https://seedance-booth-tos.tos-ap-southeast-1.bytepluses.com/branding';

export const EVENT_ASSETS: Record<EventName, EventAssets> = {
  'demo-event': {
    label: 'Demo Event',
    banner: `${BASE}/demo-banner.png`,
    poster: `${BASE}/demo-poster.png`,
    email: `${BASE}/demo-poster.png`,
  },
  summit: {
    label: 'Summit',
    banner: `${BASE}/summit-banner.png`,
    poster: `${BASE}/summit-poster.png`,
    email: `${BASE}/summit-poster.png`,
  },
  roadshow: {
    label: 'Roadshow',
    banner: `${BASE}/roadshow-banner.png`,
    poster: `${BASE}/roadshow-poster.png`,
    email: `${BASE}/roadshow-poster.png`,
  },
  expo: {
    label: 'Expo',
    banner: `${BASE}/expo-banner.png`,
    poster: `${BASE}/expo-poster.png`,
    email: `${BASE}/expo-poster.png`,
  },
};

export const EVENT_ORDER: EventName[] = ['demo-event', 'summit', 'roadshow', 'expo'];

const EVENT_IDS = new Set<string>(EVENT_ORDER);

export function isEventName(value: unknown): value is EventName {
  return typeof value === 'string' && EVENT_IDS.has(value);
}

export function normalizeEvent(value: unknown): EventName {
  return isEventName(value) ? value : DEFAULT_EVENT;
}

export const EVENT_OPTIONS: { id: EventName; label: string }[] = EVENT_ORDER.map((id) => ({
  id,
  label: EVENT_ASSETS[id].label,
}));
