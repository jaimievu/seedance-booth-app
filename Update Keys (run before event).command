#!/bin/bash
# Double-click right before the event to load fresh 12-hour keys.
cd "$(dirname "$0")" || exit 1
clear
echo "======================================================"
echo "   Update Seedance Booth keys (do this before opening)"
echo "======================================================"
echo ""
echo "1. Mint fresh temporary keys (valid ~12 hours)."
echo "2. Copy the THREE lines that look like:"
echo "       export VOLCENGINE_ACCESS_KEY=\"AKTP...\""
echo "       export VOLCENGINE_SECRET_KEY=\"...\""
echo "       export VOLCENGINE_SESSION_TOKEN=\"...\""
echo "3. Paste them below, then press RETURN on an empty line."
echo ""
echo "Paste now:"
echo "------------------------------------------------------"

TMP="$(mktemp)"
while IFS= read -r line; do
  [ -z "$line" ] && break
  printf '%s\n' "$line" >> "$TMP"
done

echo "------------------------------------------------------"
python3 scripts/update_keys.py "$TMP"
rm -f "$TMP"

echo ""
echo "Done. Now (re)start the booth with 'Start Seedance Booth'."
echo ""
read -r -p "Press Return to close."
