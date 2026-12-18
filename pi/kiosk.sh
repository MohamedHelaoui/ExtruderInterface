#!/bin/bash
# Wartet auf die Steuerung und zeigt sie im Vollbild. Verlassen mit Alt+F4.
URL=http://127.0.0.1:8321
for _ in $(seq 60); do curl -fs "$URL/api/meta" >/dev/null && break; sleep 1; done
CHROME="$(command -v chromium || command -v chromium-browser)"
exec "$CHROME" --kiosk --noerrdialogs --disable-infobars --disable-session-crashed-bubble --no-first-run \
  --password-store=basic --disable-features=Translate --user-data-dir="$HOME/.config/extruder-kiosk" "$URL"
