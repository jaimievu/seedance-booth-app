# Seedance Booth — Operator Handover (run on a laptop)

A one-page guide for whoever runs the booth. No coding needed.

## What this is
Guests take a selfie and pick a scenario on an iPad. The app **automatically**
makes a 30-second video and **emails it to the guest**. You mostly just watch.

## One-time setup (before the event)
1. This whole folder (`Seedance booth`) must be on the laptop that will run the booth.
2. The laptop needs **Node.js** installed — get the "LTS" version from https://nodejs.org and install it (just click through).
3. That laptop and the guest iPad must be on the **same Wi-Fi**.

## Load fresh keys — do this right before opening ⚠️
The booth uses temporary keys that last **~12 hours**, so they must be refreshed on
the day (otherwise uploads/videos stop).
1. Jaimie mints fresh keys and sends you the **3 lines** starting with `export VOLCENGINE_...`.
2. Double-click **`Update Keys (run before event).command`**, paste those 3 lines when asked, press **Return on an empty line**.
3. It says "Keys updated." You're good for ~12 hours. (If the booth runs longer, repeat with a new set.)

## Starting the booth
1. Double-click **`Start Seedance Booth.command`** in this folder.
   - macOS may say it's from an unidentified developer the first time — **right-click it → Open → Open**.
   - A black Terminal window opens. **Leave it open** the whole event. (First launch installs things for ~1 minute.)
2. The window prints three links. Open them:
   - **Operator screen** (this laptop): `http://localhost:4100/seedancebooth`
   - **Kiosk screen** (big display): `http://localhost:4100/booth_video_display/demo-event`
   - **Guest iPad** (shown as `http://<laptop-ip>:4100/photo?event=demo-event`)

## Running it during the event
- Guests do everything on the iPad. Each submission **auto-starts** a video — you don't press anything.
- Watch the **Operator screen → Guest Queue**:
  - **Generating** = in progress (≈3–5 min each).
  - **Done** = finished and emailed to the guest.
  - **Needs attention** = it failed twice. Read the reason and click **Retry** if you want to try again.

## If the iPad can't open the page
Almost always the Mac firewall. On the laptop: **System Settings → Network → Firewall → turn it Off** (for the event), then reload the page on the iPad.
If the laptop rejoins Wi-Fi, its address can change — re-read the link from the Terminal window (it prints the current one), or restart the launcher.

## To stop
Close the black Terminal window.

## Who to call
If something's wrong that Retry doesn't fix, contact **Jaimie** — don't delete anything in the **Asset Library** tab (those are the scenario backgrounds; deleting them breaks the templates).
