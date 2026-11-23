#!/bin/bash
# Double-click this file to run the Seedance Booth. Keep the window open.
cd "$(dirname "$0")" || exit 1
clear
echo "======================================================"
echo "   Seedance Booth — starting up"
echo "======================================================"
echo ""

# 1. Node.js check
if ! command -v node >/dev/null 2>&1; then
  echo "⚠️  Node.js is not installed on this laptop."
  echo "    Install it (LTS) from https://nodejs.org , then double-click this again."
  echo ""
  read -r -p "Press Enter to close this window."
  exit 1
fi

# 2. First-time setup
if [ ! -d node_modules ]; then
  echo "First-time setup — installing (takes about a minute)…"
  npm install || { echo "Install failed. Check your internet and try again."; read -r -p "Press Enter to close."; exit 1; }
  echo ""
fi

# 3. Find this laptop's Wi-Fi address (for the guest iPad)
IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null)

echo "======================================================"
echo "   ✅ Booth is starting. Open these links:"
echo ""
echo "   ON THIS LAPTOP (operator + kiosk):"
echo "     Operator screen : http://localhost:4100/seedancebooth"
echo "     Kiosk screen    : http://localhost:4100/booth_video_display/demo-event"
echo ""
echo "   ON THE GUEST iPad (same Wi-Fi as this laptop):"
echo "     http://${IP:-<this-laptop-IP>}:4100/photo?event=demo-event"
echo ""
echo "   Keep THIS window open during the event. Close it to stop."
echo "======================================================"
echo ""

# 4. Run it
npm run dev
