#!/bin/bash
# Richtet die Extruder-Steuerung auf einem Raspberry Pi mit Desktop ein.
# Aufruf im Projektordner:  bash pi/install.sh     (darf beliebig oft laufen)
set -euo pipefail
[ "$(id -u)" -ne 0 ] || { echo "Bitte OHNE sudo starten: bash pi/install.sh"; exit 1; }
ORDNER="$(cd "$(dirname "$0")/.." && pwd)"
NUTZER="$(id -un)"
case "$ORDNER" in *" "*) echo "Der Ordnerpfad darf keine Leerzeichen enthalten: $ORDNER"; exit 1;; esac
python3 -c 'import sys; sys.exit(sys.version_info < (3, 10))' || { echo "Python 3.10 oder neuer fehlt. Bitte das aktuelle Raspberry Pi OS installieren."; exit 1; }
echo "== Passwort für sudo wird gleich abgefragt"
sudo -v

echo "== 1/5 Programme installieren"
sudo apt-get update
sudo apt-get install -y git curl python3-serial
command -v chromium >/dev/null || command -v chromium-browser >/dev/null || sudo apt-get install -y chromium || sudo apt-get install -y chromium-browser

echo "== 2/5 Zugriff auf den USB-Anschluss"
sudo usermod -aG dialout "$NUTZER"

echo "== 3/5 Hilfsprogramm für Herunterfahren und Uhrzeit"
sudo install -o root -g root -m 755 "$ORDNER/pi/extruder-system" /usr/local/sbin/extruder-system
TMP="$(mktemp)"
echo "$NUTZER ALL=(root) NOPASSWD: /usr/local/sbin/extruder-system" > "$TMP"
sudo visudo -cf "$TMP" >/dev/null
sudo install -o root -g root -m 440 "$TMP" /etc/sudoers.d/extruder
rm -f "$TMP"

echo "== 4/5 Steuerung beim Einschalten starten"
sed -e "s|@NUTZER@|$NUTZER|g" -e "s|@ORDNER@|$ORDNER|g" "$ORDNER/pi/extruder.service" | sudo tee /etc/systemd/system/extruder.service >/dev/null
sudo systemctl daemon-reload
sudo systemctl enable extruder.service
sudo systemctl restart extruder.service

echo "== 5/5 Oberfläche im Vollbild öffnen"
mkdir -p "$HOME/.config/autostart"
cat > "$HOME/.config/autostart/extruder.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=Extruder
Exec=/bin/bash $ORDNER/pi/kiosk.sh
EOF
if command -v raspi-config >/dev/null; then
  sudo raspi-config nonint do_boot_behaviour B4 || echo "Automatische Anmeldung bitte in raspi-config einschalten."
  sudo raspi-config nonint do_blanking 1 || echo "Bildschirmschoner bitte in raspi-config ausschalten."
fi

for _ in $(seq 20); do curl -fs http://127.0.0.1:8321/api/meta >/dev/null && OK=1 && break; sleep 1; done
if [ "${OK:-0}" = 1 ]; then echo; echo "Fertig. Jetzt neu starten mit:  sudo reboot"
else echo; echo "Die Steuerung antwortet nicht. Meldungen anzeigen mit:  journalctl -u extruder -n 50"; exit 1; fi
