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

## Arduino vorbereiten
Die alten Sketche behalten. Die Einstellungen von v1 im EEPROM werden nicht überschrieben, du kannst also jederzeit zurück.

1. **Mega:** `Arduino/Extruder_Mega_v2` hochladen. Bibliothek: dieselbe `LiquidCrystal_I2C` wie bisher. AccelStepper und PID werden nicht mehr gebraucht.
2. **Uno:** vor dem Hochladen nachsehen, in welchen Pins REQ, DATA und CLOCK stecken, und oben im Sketch `PINS_WIE_SCHALTPLAN` auf 1 oder 0 stellen. Läuft der Uno heute schon richtig, kannst du ihn vorerst auch so lassen: Die neue Mega-Firmware versteht den alten Sketch.

## Erster Start an der Maschine
Ohne Filament und mit der Hand am Hauptschalter. Der STOPP-Knopf ist Software und **kein Not-Aus**.

1. Serial Monitor schließen, `start.bat` starten, Port wählen, Verbinden.
2. **Einzeltest:** jeden Motor langsam (200 Schritte/s) in beide Richtungen. „vor“ muss heißen: Zug zieht weg von der Düse, Spule wickelt auf, Guide fährt vom Nullpunkt weg. Sonst „Richtung umdrehen“.
3. **Sensoren:** Schenkel bewegen, Messuhr anheben, Werte beobachten.
4. **Kalibrieren:** der Reihe nach 1 bis 6, danach Parameter → „Im Mega speichern“.
5. **Betrieb:** Zug ohne Spule starten, danach Guide-Nullpunkt setzen und die Spule zuschalten.

## Was sich gegenüber v1 ändert
- Der Durchmesser-PID ist noch nicht enthalten, er kommt zuletzt.
- Nach jedem Einschalten muss der Guide-Nullpunkt gesetzt werden, sonst startet die Spule nicht.
- Fällt der Winkelsensor aus, stoppt die Spule. Der Zug läuft weiter.
- Fällt der PC im Betrieb weg, stoppt nach 2 s alles. Abschaltbar mit `com_stop = 0`. Vom Drehknopf gestartet läuft die Anlage ohne PC.
- Poti, Display und Drehknopf funktionieren weiter, das Menü ist neu.

## Dateien
| Datei | Inhalt |
|---|---|
| `extruder.py` | Verbindung, Aufzeichnung, lokaler Webserver |
| `web/index.html` | Oberfläche |
| `parameter.py` | Beschreibung aller Parameter und Prozessfelder |
| `demo.py` | virtuelle Anlage |
| `daten/` | Aufzeichnungen: CSV mit Messwerten, JSON mit Einstellungen und Auswertung |
| `rezepte/` | gespeicherte Rezepte |

Das Protokoll steht oben in `Extruder_Mega_v2.ino`.
