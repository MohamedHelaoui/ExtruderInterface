"""Beschreibung aller Parameter. Die Werte selbst liegen im EEPROM des Mega.
Spalten: Name, Standard, Min, Max, Einheit, Gruppe, Bezeichnung, Erklaerung, Art
Art: "maschine" = Kalibrierung/Einstellung der Anlage, "rezept" = wird pro Material gespeichert."""

PARAMETER = [
    ("zug_drv", 1600, 200, 51200, "Schritte/Umdr.", "Treiber (DIP-Schalter)", "Zug: Schritte pro Motorumdrehung", "Wie am TB6600 mit S1 bis S3 eingestellt", "maschine"),
    ("spl_drv", 3200, 200, 51200, "Schritte/Umdr.", "Treiber (DIP-Schalter)", "Spule: Schritte pro Motorumdrehung", "Wie am TB6600 mit S1 bis S3 eingestellt", "maschine"),
    ("spl_gear", 5, 0.1, 200, "1:x", "Treiber (DIP-Schalter)", "Spule: Getriebe", "5 = der Motor dreht fünfmal pro Spulenumdrehung", "maschine"),
    ("gui_drv", 6400, 200, 51200, "Schritte/Umdr.", "Treiber (DIP-Schalter)", "Guide: Schritte pro Motorumdrehung", "Wie am TB6600 mit S1 bis S3 eingestellt", "maschine"),
    ("zug_max", 1500, 50, 8000, "Schritte/s", "Zugeinheit", "Maximale Geschwindigkeit", "Poti ganz rechts = dieser Wert", "rezept"),
    ("zug_acc", 500, 20, 50000, "Schritte/s²", "Zugeinheit", "Beschleunigung", "Klein = sanfter, das Filament reißt weniger leicht", "maschine"),
    ("zug_dir", 0, 0, 1, "0/1", "Zugeinheit", "Drehrichtung", "Umdrehen, wenn der Zug rückwärts läuft", "maschine"),
    ("zug_spmm", 0, 0, 10000, "Schritte/mm", "Zugeinheit", "Schritte pro mm Filament", "0 = noch nicht kalibriert", "maschine"),
    ("zug_src", 0, 0, 1, "0/1", "Zugeinheit", "Sollwert-Quelle", "0 = Poti, 1 = PC", "maschine"),
    ("zug_set", 0, 0, 8000, "Schritte/s", "Zugeinheit", "Sollwert vom PC", "Gilt nur, wenn die Quelle = 1 ist", "rezept"),
    ("spl_max", 4000, 50, 8000, "Schritte/s", "Spule", "Maximale Geschwindigkeit", "Geschwindigkeit beim Winkel dan_min", "rezept"),
    ("spl_acc", 2000, 20, 50000, "Schritte/s²", "Spule", "Beschleunigung", "", "maschine"),
    ("spl_dir", 0, 0, 1, "0/1", "Spule", "Drehrichtung", "", "maschine"),
    ("spl_spr", 16000, 200, 200000, "Schritte/Umdr.", "Spule", "Schritte pro Spulenumdrehung", "Wert aus v1: 16000", "maschine"),
    ("gui_max", 5000, 50, 8000, "Schritte/s", "Guide", "Maximale Geschwindigkeit", "", "maschine"),
    ("gui_acc", 5000, 20, 50000, "Schritte/s²", "Guide", "Beschleunigung", "", "maschine"),
    ("gui_dir", 0, 0, 1, "0/1", "Guide", "Drehrichtung", "", "maschine"),
    ("gui_spmm", 799.54, 1, 20000, "Schritte/mm", "Guide", "Schritte pro mm", "8-mm-Spindel mit 6400 Schritten/Umdrehung", "maschine"),
    ("gui_start", 0, -50, 300, "mm", "Guide", "Startpunkt der Wicklung", "0 = genau am gespeicherten Nullpunkt, sonst Verschiebung nach rechts", "rezept"),
    ("gui_width", 45, 1, 300, "mm", "Guide", "Wickelbreite", "Innenbreite der Spule minus Filamentdicke", "rezept"),
    ("gui_pitch", 1.75, 0.1, 10, "mm/Umdr.", "Guide", "Lagenabstand", "Etwa Filamentdurchmesser, etwas mehr gegen Überlappen", "rezept"),
    ("dan_min", 250, 0, 720, "°", "Spannung (Winkel)", "Winkel: Spule volle Geschwindigkeit", "", "maschine"),
    ("dan_max", 359, 0, 720, "°", "Spannung (Winkel)", "Winkel: Spule steht", "Darf über 360 liegen", "maschine"),
    ("dan_filt", 0.1, 0, 5, "s", "Spannung (Winkel)", "Glättung", "Größer = ruhiger, aber träger", "maschine"),
    ("dia_set", 1.75, 0.5, 5, "mm", "Durchmesser", "Sollwert", "", "rezept"),
    ("dia_tol", 0.05, 0.005, 1, "± mm", "Durchmesser", "Toleranz", "Für Anzeige und Auswertung", "rezept"),
    ("dia_off", 0, -5, 5, "mm", "Durchmesser", "Korrektur Nullpunkt", "Kommt aus der Kalibrierung", "maschine"),
    ("dia_scale", 1, 0.5, 2, "Faktor", "Durchmesser", "Korrektur Steigung", "Kommt aus der Kalibrierung", "maschine"),
    ("dia_lo", 0.5, -1, 5, "mm", "Durchmesser", "Plausibel ab", "Darunter gilt die Messung als ungültig", "maschine"),
    ("dia_hi", 3.5, 0.1, 12, "mm", "Durchmesser", "Plausibel bis", "Darüber gilt die Messung als ungültig", "maschine"),
    ("com_stop", 1, 0, 1, "0/1", "Sicherheit", "Stopp bei Verbindungsverlust", "1 = Motoren stoppen, wenn der PC im Betrieb wegfällt", "maschine"),
    ("enc_steps", 4, 1, 40, "Signale/Schritt", "Drehknopf", "Unempfindlichkeit", "Größer = du musst weiter drehen. Meist 4 oder 2 pro Raste", "maschine"),
    ("enc_filt", 2, 1, 20, "ms", "Drehknopf", "Entprellung", "Größer, wenn der Knopf springt. Zu groß verliert schnelle Drehungen", "maschine"),
    ("enc_dir", 0, 0, 1, "0/1", "Drehknopf", "Drehrichtung", "Umdrehen, wenn das Menü in die falsche Richtung läuft", "maschine"),
    ("enc_inc", 50, 1, 500, "Schritte/s", "Drehknopf", "Schrittweite beim Verstellen", "So viel ändert ein Menüschritt die Geschwindigkeit am Display", "maschine"),
]
FELDER = ("name", "std", "min", "max", "einheit", "gruppe", "titel", "hilfe", "art")
LISTE = [dict(zip(FELDER, p)) for p in PARAMETER]
REZEPT = [p["name"] for p in LISTE if p["art"] == "rezept"]

# Was eine Variante umschaltet: alles zum Ausprobieren. Kalibrierung, Drehrichtungen und der Massstab
# (Sollwert, Toleranz) gehoeren nicht dazu, sonst waeren die Ergebnisse nicht vergleichbar.
VARIANTE = ["zug_set", "zug_max", "zug_acc", "spl_max", "spl_acc", "dan_min", "dan_max", "dan_filt", "gui_start", "gui_width", "gui_pitch", "gui_max", "gui_acc"]
# Diese Werte sind Schritte und haengen daher von Treiber und Getriebe ab
SKALIERT = {"zug_max": ["zug_drv"], "zug_set": ["zug_drv"], "zug_acc": ["zug_drv"], "spl_max": ["spl_drv", "spl_gear"], "spl_acc": ["spl_drv", "spl_gear"],
            "gui_max": ["gui_drv"], "gui_acc": ["gui_drv"]}

# Werte, die der Arduino nicht kennt. Sie werden von Hand eingetragen und mit jeder Aufzeichnung gespeichert.
PROZESS = [dict(zip(("name", "titel", "einheit", "typ"), p)) for p in [
    ("material", "Material", "", "text"),
    ("charge", "Hersteller / Charge", "", "text"),
    ("trocknung", "Trocknung", "°C / h", "text"),
    ("dichte", "Dichte", "g/cm³", "zahl"),
    ("schnecke", "Schneckendrehzahl", "1/min", "zahl"),
    ("drehmoment", "Drehmoment", "Nm", "zahl"),
    ("druck", "Massedruck", "bar", "zahl"),
    ("t1", "Temperatur Zone 1", "°C", "zahl"),
    ("t2", "Temperatur Zone 2", "°C", "zahl"),
    ("t3", "Temperatur Zone 3", "°C", "zahl"),
    ("t_duese", "Temperatur Düse", "°C", "zahl"),
    ("duese", "Düsendurchmesser", "mm", "zahl"),
    ("t_wasser", "Wassertemperatur", "°C", "zahl"),
    ("abstand", "Abstand Düse → Messuhr", "mm", "zahl"),
    ("luftspalt", "Abstand Düse → Wasser", "mm", "zahl"),
    ("notiz", "Notiz", "", "text"),
]]
