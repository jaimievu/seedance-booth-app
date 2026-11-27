# Seedance Booth

An event-booth AI video platform built on **Seedance 2.5**. A guest uploads a
portrait, the operator registers it in the **ModelArk Asset Library**, picks one
of four story templates, and the system generates a **single-call ~30s
personalised video** (no scene-stitching), emails it to the guest, and plays it
on a kiosk display. Multi-event: one deployment serves several events at once
with per-event branding and data isolation.

This is a focused rebuild of `chuwenchang001/shortpilot`, re-architected for
Seedance 2.5 single-call generation and the real-face Asset Library workflow.

## Why the Asset Library is mandatory

Seedance 2.5 **hard-blocks real human faces** in reference images
(`InputImageSensitiveContentDetected.PrivacyInformation`) and it is **not**
bypassable with a force flag. The only working path is:

1. Register the face in the account's **ModelArk Asset Library** (the "Private
   Virtual Library").
2. Reference it in the generation call as **`asset://<asset-id>`** with
   `role: "reference_image"`.

Passing the same face as a plain or signed TOS URL does **not** clear the filter
— the check is content-based. So this app registers every portrait **and** every
scene-reference image in the library, and the generator is only ever handed
`asset://` handles. See `lib/assets.ts` and `lib/seedance.ts`.

> Requires the account/endpoint to have the authorized-portrait / real-person
> capability enabled. Without it, generation with real faces will still be
> blocked even through the library.

## Architecture

| Concern | Implementation |
|---|---|
| Framework | Next.js 14 (App Router) + React + TypeScript + Tailwind |
| Generation | `lib/seedance.ts` — one data-plane task per video, `asset://` refs, auto-retry on transient failures |
| Asset Library | `lib/assets.ts` + `lib/byteplus-signer.ts` (TS-native Volcengine SigV4 — no Python) |
| Storage | `lib/tos.ts` — `@volcengine/tos-sdk` direct; one bucket, `photos/` `assets/` `videos/` prefixes |
| Jobs | `lib/booth-jobs.ts` — async job registry, JSON-persisted, polled by the UI |
| History | `lib/story-history.ts` — flat JSON (contains guest PII; gitignored) |
| Email | `lib/email.ts` — nodemailer completion email |
| Events | `lib/event-assets.ts` / `event-config.ts` / `event-filter.ts` |

### Generation flow

```
guest /photo  ──upload──▶  TOS photos/            (public-read)
operator picks photo  ──▶  CreateAsset(URL)  ──▶  asset://<portrait-id>
operator picks template + attaches scene-ref assets (asset://<scene-id>…)
POST /api/generate  ──▶  createTask(model=ep-…, content=[text, asset:// refs])
                          poll → completed → back up video to TOS videos/
                          → append history → email guest
kiosk  ──▶  /api/booth-video-display/sync  (plays history TOS URLs, shuffled)
```

Key difference from the original: **no FFmpeg stitching, no two-scene chaining,
no n8n, no external HTTP wrapper services, no Python.** One Seedance 2.5 call
renders the whole clip.

## Pages

- `/photo` — guest mobile portrait capture (`?event=<id>`).
- `/seedancebooth` — operator console: **Create Video**, **Templates**, **Asset Library**, **Generated Videos**, plus the active-event switcher.
- `/booth_video_display/<event>` — full-screen kiosk playback.

## API routes

| Route | Purpose |
|---|---|
| `POST /api/photo/upload`, `GET /api/photo/list` | guest photos in TOS |
| `POST /api/assets/upload` (file or `{url}`), `GET /api/assets/list`, `DELETE /api/assets/delete`, `POST /api/assets/init-group` | Asset Library |
| `GET/POST/DELETE /api/booth-stories` | story templates CRUD |
| `POST /api/generate` → jobId | start a generation |
| `GET /api/status/<jobId>` | poll a job |
| `GET /api/booth-jobs` | list jobs |
| `GET/POST /api/event-config` | active event |
| `GET /api/history` | generated videos |
| `POST /api/send-email` | (re)send a completion email |
| `GET/POST /api/booth-video-display/sync` | kiosk playlist |

## The four templates

Seeded in `data/booth-stories.json`, authored for Seedance 2.5 (guest = `@Image 1`
likeness, scene refs = `@Image 2…`, light `{dialogue}`):

1. **Skybound Relic Run** — leap across floating sky-temple rocks to activate a glowing relic altar.
2. **Deep-Sea Dive** — a handheld freediving holiday vlog over a shallow, sunlit coral reef.
3. **Christmas Time** — a snowy London Christmas chase after a flyaway red scarf, ending at a mulled-wine chalet.
4. **Space Journey** — pilot a spacecraft to a copper-gold planet with a robot companion, ending in a selfie.

All are editable in the console's **Templates** tab.

> **Sharing / reusing these templates.** The `sceneAssetIds` in
> `data/booth-stories.json` are `asset://` IDs registered in the original
> author's BytePlus account, and the reference images themselves are **not**
> included in this repo. To run the booth on your own account, bring **your own
> reference assets** — upload them in the console's **Asset Library** tab (or
> with your own upload script) and attach them to a template in the **Templates**
> tab. If you'd rather reuse the author's original reference assets, **contact
> Jaimie**.

## Setup

```bash
cp .env.example .env.local     # fill in the credentials below
npm install
npm run dev                    # http://localhost:4100
```

Fill in `.env.local`:

- `BYTEPLUS_API_KEY` + `BYTEPLUS_ENDPOINT_ID=ep-20260924013050-fpxh6` — Seedance 2.5 data plane.
- `BYTEPLUS_ACCESS_KEY` / `BYTEPLUS_SECRET_KEY` — **Asset Library AK/SK** (SigV4). Pass the SK verbatim; never base64-decode it.
- `TOS_ACCESS_KEY` / `TOS_SECRET_KEY` + `TOS_BUCKET=seedance-booth-tos` — object storage.
- `SMTP_*` — completion email (optional; generation works without it).

Then verify the library credentials once:

```bash
curl -X POST http://localhost:4100/api/assets/init-group
# → { "ok": true, "groupId": "group-..." }
```

## Deploying

Two ways to run it for an event.

### Option A — Host it online (Railway / Render / Fly.io)

Put the app on a public URL so guests, the operator and the kiosk just open a
link from anywhere — no shared network needed.

1. Point the host at this repo and let it build a Next.js app (`npm run build` → `npm run start`).
2. Set every secret from `.env.example` as an **environment variable** in the host's dashboard (there is no `.env.local` in the cloud). Temporary `AKTP…` STS keys work fine — just note they expire ~12h, so refresh the three values (and restart the service) before each event or whenever they lapse. Permanent `AK/SK`, if you have them, skip the refresh.
3. **Port:** the start script pins `4100` (`next start -p 4100`). Hosts that inject a `$PORT` (Railway/Render) should set the service port to **4100**, or change the script to `next start -p ${PORT:-4100}`.
4. **Persist `data/`:** runtime state (captures, job/history JSON, the asset-group cache) is written under `DATA_DIR` (`./data`). On ephemeral hosts this is wiped on every redeploy/restart — mount a **persistent volume at `DATA_DIR`** so the queue, history and kiosk feed survive. (Finished videos live in TOS, so they're safe regardless; only the index is in `data/`.)
5. Run a **single instance** — jobs are tracked in-process; do not scale to 2+.
6. Set `NEXT_PUBLIC_SITE_URL` to the public URL.
7. **Lock down `/seedancebooth`** — there is no built-in auth, so on a public URL the operator console is exposed. Put it behind the host's access control, a VPN, or at minimum a reverse-proxy password.

Guests then open `https://<your-app>/photo?event=<id>` on their own phones.

### Option B — One laptop on the venue Wi-Fi (local, private)

Run it on the operator laptop and keep all traffic on the local network — nothing
is exposed to the internet.

1. The operator laptop and every guest device (iPad/phones) + the kiosk screen must be on the **same Wi-Fi**.
2. Start it with `npm run dev` (or double-click **`Start Seedance Booth.command`**, which also prints the links and the laptop's LAN address).
3. Open:
   - Operator (this laptop): `http://localhost:4100/seedancebooth`
   - Kiosk (big screen): `http://localhost:4100/booth_video_display/<event>`
   - Guest device: `http://<laptop-LAN-IP>:4100/photo?event=<id>`
4. Allow incoming connections through the laptop **firewall** (macOS: System Settings → Network → Firewall), or guest devices can't reach it.
5. Keep the laptop awake and the terminal open for the whole event. If the laptop rejoins Wi-Fi its IP can change — re-read it from the launcher output.

No hosting needed and guest data stays on your machine, but it only works within
the venue and the laptop must stay running.

## Still to do before a live booth

- [ ] Provide the **AK/SK** (Asset Library + TOS) in `.env.local`.
- [ ] Re-register each template's **scene reference images** on your own account (Asset Library tab → attach in Templates tab). The seeded `sceneAssetIds` point to the original author's account and the images aren't in this repo — see the sharing note above.
- [ ] Replace the placeholder **event branding images** and event ids in `lib/event-assets.ts`.
- [ ] Put `/seedancebooth` behind auth/VPN — there is **no built-in authentication**, and `data/story-history.json` holds guest PII.
- [ ] Confirm the endpoint has real-person capability enabled (see the Asset Library note above).

## Data & security notes

- Flat-JSON stores under `DATA_DIR` (default `./data`). Single-process only; migrate to a DB to scale past one app instance.
- `data/story-history.json`, `data/booth-jobs.json`, and `data/asset-group.json` are gitignored; `booth-stories.json` and `event-config.json` are tracked.
