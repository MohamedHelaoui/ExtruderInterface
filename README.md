# Extruder-Steuerung

Python-Oberfläche und Arduino-Firmware für eine Filament-Extrusionslinie: Zugeinheit, Spannungsmessung (AS5600), Guide, Spule und Durchmessermessung mit einer Mitutoyo-Messuhr.

> Stand: im Chip-Simulator getestet, noch nicht an der echten Maschine.

## Zuerst ohne Maschine ausprobieren
Python 3.10 oder neuer installieren (python.org), dann `start_demo.bat` doppelklicken. Unter Linux/Mac: `python3 extruder.py --demo`

## Einmal einrichten, danach automatisch aktuell
1. Git für Windows installieren: https://git-scm.com/download/win
2. Im gewünschten Ordner eine Eingabeaufforderung öffnen und eingeben:
   `git clone https://github.com/MohamedHelaoui/ExtruderInterface.git`
3. Ab jetzt immer `start.bat` aus diesem Ordner benutzen. Sie holt vor jedem Start die neueste Version. Ohne Internet startet die vorhandene.

Messdaten, Rezepte und Einstellungen bleiben bei Updates erhalten. Programmdateien nicht selbst ändern, sonst kann Git sie nicht aktualisieren. Verlangt eine neue Version auch eine neue Mega-Firmware, zeigt die Oberfläche das an.

## Auf dem Raspberry Pi
Braucht Raspberry Pi OS **mit Desktop** (64-bit, Pi 3 oder neuer) und einmal Internet. Im Terminal:
```
cd ~
git clone https://github.com/MohamedHelaoui/ExtruderInterface.git
cd ExtruderInterface
bash pi/install.sh
sudo reboot
```
Danach öffnet sich die Oberfläche beim Einschalten im Vollbild und verbindet sich selbst mit dem Mega. Vollbild verlassen: Alt+F4. Eine Tastatur ist nicht nötig: Ein Klick auf ein Feld öffnet Zahlenblock, Regler oder Buchstaben. Unter „Raspberry Pi“ gibt es Herunterfahren, Uhrzeit, Update und das Kopieren auf einen USB-Stick. Meldungen: `journalctl -u extruder -n 50`

## Arduino vorbereiten
Die alten Sketche behalten. Die Einstellungen von v1 im EEPROM werden nicht überschrieben, du kannst also jederzeit zurück.

1. **Mega:** Es gibt zwei Versionen. Beide benutzen denselben Speicher, Kalibrierung und Nullpunkt bleiben beim Wechsel erhalten.
   - `Arduino/Extruder_Mega_v3`: **ohne** Display, Poti und Drehknopf, Bedienung nur über Raspberry Pi oder PC. Braucht keine Zusatz-Bibliothek.
   - `Arduino/Extruder_Mega_v2`: **mit** Display, Poti und Drehknopf. Braucht dieselbe `LiquidCrystal_I2C` wie bisher.
2. **Uno:** `Arduino/Messuhr_Uno_v2` hochladen. Die Pins 3, 4, 6 und 7 sind schon richtig eingestellt. Der alte `Sender.ino` funktioniert auch weiter, meldet aber keinen Fehler, wenn die Messuhr ausfällt.

## Erster Start an der Maschine
Ohne Filament und mit der Hand am Hauptschalter. Der STOPP-Knopf ist Software und **kein Not-Aus**.

1. Serial Monitor schließen, `start.bat` starten, Port wählen, Verbinden.
2. **Einzeltest:** jeden Motor langsam (200 Schritte/s) in beide Richtungen. „vor“ muss heißen: Zug zieht weg von der Düse, Spule wickelt auf, Guide fährt vom Nullpunkt weg. Sonst „Richtung umdrehen“.
3. **Sensoren:** Schenkel bewegen, Messuhr anheben, Werte beobachten.
4. **Kalibrieren:** der Reihe nach 1 bis 6, danach Parameter → „Im Mega speichern“.
5. **Betrieb:** Zug ohne Spule starten, danach „Guide zum Nullpunkt“ und die Spule zuschalten.

## Was sich gegenüber v1 ändert
- Der Durchmesser-PID ist noch nicht enthalten, er kommt zuletzt.
- Der Guide-Nullpunkt wird einmal unter Kalibrieren gespeichert und bleibt nach dem Ausschalten erhalten. Neu speichern nach: Strom weg während der Fahrt, Guide von Hand verschoben, Not-Aus während der Fahrt.
- DIP-Schalter am TB6600 geändert? Nur den Wert unter Parameter → Treiber anpassen, alle abhängigen Werte werden umgerechnet.
- Fällt der Winkelsensor aus, stoppt die Spule. Der Zug läuft weiter.
- Fällt der PC im Betrieb weg, stoppt nach 2 s alles. Abschaltbar mit `com_stop = 0`. Vom Drehknopf gestartet läuft die Anlage ohne PC.
- Mit v2 funktionieren Poti, Display und Drehknopf weiter, das Menü ist neu. Mit v3 stoppen die Motoren immer, wenn die Verbindung wegfällt.

## Dateien
| Datei | Inhalt |
|---|---|
| `extruder.py` | Verbindung, Aufzeichnung, lokaler Webserver |
| `web/index.html` | Oberfläche |
| `parameter.py` | Beschreibung aller Parameter und Prozessfelder |
| `demo.py` | virtuelle Anlage |
| `daten/` | Aufzeichnungen: CSV mit Messwerten, JSON mit Einstellungen und Auswertung |
| `rezepte/` | gespeicherte Rezepte |
| `varianten/` | Parameter-Varianten zum Umschalten und Vergleichen |

Das Protokoll steht oben in `Extruder_Mega_v2.ino`.
