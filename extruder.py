"""EXTRUDER-STEUERUNG
   python extruder.py            mit Maschine
   python extruder.py --demo     ohne Maschine ausprobieren
Die Oberflaeche oeffnet sich im Browser und ist nur auf diesem Rechner erreichbar."""
import argparse, csv, json, os, re, shutil, signal, subprocess, threading, time, webbrowser
from collections import deque
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from statistics import mean, pstdev

from demo import DemoMega
from parameter import LISTE, PROZESS, REZEPT
from protokoll import pack, unpack

try:
    import serial
    from serial.tools import list_ports
except ImportError:
    serial = None

HIER = Path(__file__).resolve().parent
DATEN, REZEPTE, EINST = HIER / "daten", HIER / "rezepte", HIER / "einstellungen.json"
FELDER = ("ms", "mode", "spool", "vz", "vs", "vg", "pz", "ps", "pg", "winkel", "droh", "d", "poti", "flags", "knopf")
GANZ = {"ms", "mode", "spool", "vz", "vs", "vg", "pz", "ps", "pg", "flags", "knopf"}
F_DIA = 2


def firmware_im_ordner():
    """Versionsnummer des Mega-Sketches, der neben diesem Programm liegt."""
    try: return re.search(r'FW_VERSION "([\d.]+)"', (HIER / "Arduino/Extruder_Mega_v2/Extruder_Mega_v2.ino").read_text("utf-8")).group(1)
    except (OSError, AttributeError): return None


class Fehler(Exception):
    pass


def datei(name):
    """Sicherer Dateiname ohne Pfadanteile."""
    n = re.sub(r"[^\w\-. ]", "_", str(name)).strip(" .")[:60]
    if not n: raise Fehler("Bitte einen Namen eingeben")
    return n


def lies_json(p, sonst):
    try: return json.loads(p.read_text("utf-8"))
    except (OSError, ValueError): return sonst


def schreib_json(p, o):
    p.parent.mkdir(exist_ok=True)
    t = p.with_suffix(".tmp"); t.write_text(json.dumps(o, ensure_ascii=False, indent=2), "utf-8"); t.replace(p)


class Anlage:
    """Verbindung zum Mega, letzter Zustand, Verlauf und Aufzeichnung."""

    def __init__(self):
        self.ser = None; self.port = None; self.wunsch = None; self.version = None
        self.lock, self.wlock, self.dlock = threading.Lock(), threading.Lock(), threading.RLock()
        self.antwort = None; self.warte = None; self.da = threading.Event()
        self.params, self.verlauf = {}, deque(maxlen=18000)          # 30 min bei 10 Hz
        self.nr = 0; self.t_letzte = 0; self.schlecht = 0
        self.meld = deque(maxlen=50); self.mnr = 0
        self.rec = None
        e = lies_json(EINST, {}); self.prozess = e.get("prozess", {}); self.letzter = e.get("port"); self.auto = False
        threading.Thread(target=self._takt, daemon=True).start()

    # ---- Meldungen / Einstellungen
    def melde(self, text, art="info"):
        with self.dlock:
            self.mnr += 1; self.meld.append({"nr": self.mnr, "zeit": datetime.now().strftime("%H:%M:%S"), "art": art, "text": text})

    def merke(self): schreib_json(EINST, {"prozess": self.prozess, "port": self.letzter})

    # ---- Verbindung
    def verbinde(self, port):
        self.trenne()                                                  # beendet auch das automatische Suchen
        self._oeffne(port)
        self.wunsch = port
        if port != "demo": self.letzter = port; self.merke()

    def _oeffne(self, port):
        if port == "demo": s = DemoMega()
        else:
            if serial is None: raise Fehler("pyserial fehlt: python -m pip install pyserial")
            s = serial.Serial(); s.port, s.baudrate, s.timeout, s.write_timeout = port, 115200, 0.1, 1
            s.dtr = s.rts = False                                     # moeglichst kein Reset des Mega beim Verbinden
            try: s.open()
            except (serial.SerialException, OSError) as e: raise Fehler(f"{port} lässt sich nicht öffnen. Ist der Serial Monitor noch offen? ({e})")
        self.version = None; self.params = {}; self.ser = s; self.port = port
        threading.Thread(target=self._lesen, args=(s,), daemon=True).start()
        for _ in range(8):                                            # nach einem Reset braucht der Mega ca. 2 s
            try: self._senden("HELLO")
            except Fehler: break
            for _ in range(8):
                if self.version: break
                time.sleep(0.1)
            if self.version: break
        if not self.version:
            self._zu(s); raise Fehler("Keine Antwort. Ist Extruder_Mega_v2 auf dem Mega und der richtige Port gewählt?")
        self.lade_params(); self.melde(f"Verbunden mit {port} (Firmware {self.version})", "ok")

    def _zu(self, s):
        if self.ser is s: self.ser = None
        try: s.close()
        except Exception: pass

    def trenne(self):
        self.wunsch = None; self.auto = False; s = self.ser
        if s:
            try: self.befehl("MODE STOP")
            except Fehler: pass
            self._zu(s); self.melde("Verbindung getrennt")

    def _takt(self):
        """Lebenszeichen an den Mega und automatisches Wiederverbinden."""
        n = 0
        while True:
            time.sleep(0.4); n += 1
            if self.ser and self.version:
                try: self._senden("PING")
                except Fehler: pass
            elif self.auto and not self.ser and not self.wunsch and n % 6 == 0:
                da = usb_ports()                                       # Raspberry Pi: Arduino von selbst suchen
                for p in sorted((x["port"] for x in da if x["arduino"] or x["port"] == self.letzter), key=lambda x: x != self.letzter):
                    try: self._oeffne(p)
                    except Fehler: continue
                    if not self.auto: self._zu(self.ser); break
                    if p != self.letzter: self.letzter = p; self.merke()   # wunsch bleibt leer: der Port kann sich beim Umstecken aendern
                    break
            elif self.wunsch and not self.ser and n % 6 == 0:
                try: self._oeffne(self.wunsch)
                except Fehler: pass

    def _senden(self, text):
        s = self.ser
        if not s: raise Fehler("Nicht verbunden")
        try:
            with self.wlock: s.write(pack(text))
        except Exception as e:
            self._verloren(s); raise Fehler(f"Senden fehlgeschlagen: {e}")

    def _verloren(self, s):
        if self.ser is s: self._zu(s); self.melde("USB-Verbindung verloren", "fehler")

    def befehl(self, text, zeit=2.0):
        """Befehl senden und auf OK/ERR warten."""
        with self.lock:
            self.warte = text.split()[0]; self.antwort = None; self.da.clear()
            self._senden(text)
            if self.warte in ("M", "PING"): self.warte = None; return ""
            ok = self.da.wait(zeit); self.warte = None
            if not ok: raise Fehler(f"Der Mega hat auf „{text}“ nicht geantwortet")
            art, rest = self.antwort
        if art == "ERR": raise Fehler(rest)
        return rest

    def stopp(self):
        """Wartet auf keinen anderen Befehl und wird mehrfach gesendet."""
        for _ in range(3): self._senden("STOP")

    def lade_params(self): self.befehl("GET", 4)

    def setze(self, name, wert):
        r = self.befehl(f"SET {name} {float(wert):.6g}").split()
        self.params[r[0]]["wert"] = float(r[1])
        if name.endswith(("_drv", "_gear")): self.lade_params()        # der Mega hat abhaengige Werte umgerechnet

    def _lesen(self, s):
        buf = b""
        while self.ser is s:
            try: buf += s.readline()
            except Exception: self._verloren(s); return
            if not buf.endswith(b"\n"): buf = buf[-300:]; continue
            z, buf = buf, b""
            t = unpack(z)
            if t is None:
                if z.strip(): self.schlecht += 1
                continue
            try: self._zeile(t)
            except (ValueError, IndexError, KeyError): self.schlecht += 1

    def _zeile(self, t):
        if t.startswith("T,"): return self._messwert(t.split(",")[1:])
        w = t.split(" ", 2)
        if w[0] == "P":
            n, v, lo, hi = t.split()[1:]; self.params[n] = {"wert": float(v), "min": float(lo), "max": float(hi)}
        elif w[0] == "ID":
            if self.version and self.params: self.melde("Der Mega hat neu gestartet. Guide-Nullpunkt neu setzen!", "fehler")
            self.version = t.split()[-1]
        elif w[0] in ("OK", "ERR"):
            rest = w[2] if len(w) > 2 else ""
            if self.warte == w[1]: self.antwort = (w[0], rest); self.da.set()
            elif w[0] == "ERR": self.melde(rest or t, "fehler")
        elif w[0] == "EV":
            _, _, achse, pos = t.split(); self.melde(f"Fahrt {achse} fertig", "ok")

    def _messwert(self, w):
        if len(w) == len(FELDER) - 1: w = [*w, "0"]                    # Firmware 2.0 kennt den Drehknopf noch nicht
        m = {k: (int(x) if k in GANZ else float(x)) for k, x in zip(FELDER, w, strict=True)}
        with self.dlock:
            self.t_letzte = m["t"] = time.time(); self.nr += 1; m["nr"] = self.nr
            self.verlauf.append(m)
            if self.rec: self._rec_zeile(m)

    # ---- Aufzeichnung
    def rec_start(self, name):
        with self.dlock:
            if self.rec: raise Fehler("Es läuft schon eine Aufzeichnung")
            if not self.verlauf or not self.ser: raise Fehler("Keine Messwerte, bitte erst verbinden")
            DATEN.mkdir(exist_ok=True)
            p = DATEN / f"{datetime.now():%Y-%m-%d_%H-%M-%S}_{datei(name or 'Versuch')}.csv"
            f = p.open("w", newline="", encoding="utf-8-sig"); c = csv.writer(f, delimiter=";")
            c.writerow(["zeit_s", "uhrzeit", "modus", "spule_an", "zug_schritte_s", "zug_mm_s", "laenge_m", "spule_schritte_s",
                        "guide_mm", "winkel_grad", "durchmesser_roh_mm", "durchmesser_mm", "gueltig", "flags", "markierung"])
            pz = self.verlauf[-1]["pz"]
            self.rec = {"p": p, "f": f, "c": c, "t0": time.time(), "pz": pz, "len": 0, "marke": "", "n": 0, "d": [], "marken": [],
                        "params": {k: v["wert"] for k, v in self.params.items()}, "start": datetime.now().isoformat(timespec="seconds")}

    def _rec_zeile(self, m):
        r = self.rec
        if m["pz"] >= r["pz"]: r["len"] += m["pz"] - r["pz"]
        r["pz"] = m["pz"]; r["n"] += 1
        if r["n"] % 2 and not r["marke"]: return                       # 5 Hz genuegt, die Messuhr liefert auch nur 5 Hz
        k = self.params.get("zug_spmm", {}).get("wert", 0); g = self.params.get("gui_spmm", {}).get("wert", 0)
        ok = not m["flags"] & F_DIA
        if ok: r["d"].append(m["d"])
        z = [round(m["t"] - r["t0"], 2), datetime.fromtimestamp(m["t"]).strftime("%H:%M:%S"), m["mode"], m["spool"], m["vz"],
             round(m["vz"] / k, 3) if k else "", round(r["len"] / k / 1000, 4) if k else "", m["vs"],
             round(m["pg"] / g, 3) if g else "", m["winkel"], m["droh"], m["d"], int(ok), m["flags"], r["marke"]]
        r["c"].writerow([str(x).replace(".", ",") if isinstance(x, float) else x for x in z])
        r["marke"] = ""
        if r["n"] % 50 == 0: r["f"].flush()

    def marke(self, text):
        with self.dlock:
            if not self.rec: raise Fehler("Es läuft keine Aufzeichnung")
            t = " ".join(str(text).split())[:120] or "Marke"
            t = t.lstrip("=+-@") or "Marke"                            # Excel soll nichts als Formel lesen
            self.rec["marke"] = t
            self.rec["marken"].append({"zeit_s": round(time.time() - self.rec["t0"], 1), "text": t})

    def rec_stopp(self):
        with self.dlock:
            r, self.rec = self.rec, None
        if not r: raise Fehler("Es läuft keine Aufzeichnung")
        r["f"].close(); k = r["params"].get("zug_spmm"); d = r["d"]; s, tol = r["params"].get("dia_set", 1.75), r["params"].get("dia_tol", .05)
        info = {"start": r["start"], "dauer_s": round(time.time() - r["t0"], 1), "laenge_m": round(r["len"] / k / 1000, 3) if k else None,
                "prozess": self.prozess, "parameter": r["params"], "marken": r["marken"],
                "durchmesser": {"mittel": round(mean(d), 4), "streuung": round(pstdev(d), 4), "min": min(d), "max": max(d),
                                "in_toleranz_prozent": round(100 * sum(abs(x - s) <= tol for x in d) / len(d), 1)} if d else None}
        schreib_json(r["p"].with_suffix(".json"), info)
        self.melde(f"Gespeichert: {r['p'].name}", "ok")

    # ---- Zustand fuer die Oberflaeche
    def zustand(self, seit, mseit):
        with self.dlock:
            neu = []
            for m in reversed(self.verlauf):
                if m["nr"] <= seit: break
                neu.append(m)
            neu.reverse()
            if len(neu) > 3000: neu = neu[::len(neu) // 3000 + 1] + [neu[-1]]
            r = self.rec
            return {"verbunden": bool(self.ser and self.version), "port": self.port if self.ser else None, "sucht": bool((self.wunsch or self.auto) and not self.ser),
                    "version": self.version, "fw_ordner": FW, "start": START, "frisch": time.time() - self.t_letzte < 1.5, "nr": self.nr, "werte": neu, "params": self.params,
                    "schlecht": self.schlecht, "meldungen": [x for x in self.meld if x["nr"] > mseit],
                    "rec": {"name": r["p"].name, "dauer": time.time() - r["t0"], "schritte": r["len"], "marken": len(r["marken"])} if r else None}

    def mittel(self, sek):
        """Mittelwert der Rohwerte ueber die letzten Sekunden, fuer die Kalibrierung."""
        with self.dlock: w = [m for m in self.verlauf if m["t"] > time.time() - sek]
        d = [m["droh"] for m in w if m["droh"] or not m["flags"] & F_DIA]
        if len(d) < 5: raise Fehler("Zu wenige gültige Messwerte")
        a = [m["winkel"] for m in w]
        return {"d": mean(d), "d_s": pstdev(d), "winkel": mean(a), "n": len(d)}


A = None
FW = firmware_im_ordner()
START, PI = int(time.time() * 1000), False


def usb_ports():
    return [{"port": p.device, "text": p.description, "arduino": p.vid in (0x2341, 0x2A03, 0x1A86)} for p in list_ports.comports()] if serial else []


def lauf(*b, zeit=60, **k):
    try: return subprocess.run(b, cwd=HIER, capture_output=True, text=True, timeout=zeit, **k)
    except (OSError, subprocess.TimeoutExpired) as e: raise Fehler(f"{b[0]} hat nicht funktioniert: {e}")


def ruhe():
    if A.ser and A.verlauf and A.verlauf[-1]["mode"]: raise Fehler("Bitte zuerst die Motoren stoppen")
    if A.rec: raise Fehler("Bitte zuerst die Aufzeichnung beenden")


def pi_system(*a):
    if lauf("sudo", "-n", "/usr/local/sbin/extruder-system", *a).returncode: raise Fehler("Nicht erlaubt. Bitte bash pi/install.sh noch einmal ausführen.")


def pi_update():
    """Neueste Version holen. Antwort: Text fuer die Oberflaeche, Neustart noetig ja/nein."""
    vorher = lauf("git", "rev-parse", "HEAD").stdout
    if lauf("git", "fetch", "-q", "origin", "main", env={**os.environ, "GIT_TERMINAL_PROMPT": "0"}).returncode: raise Fehler("Kein Internet, die vorhandene Version bleibt")
    if lauf("git", "merge", "--ff-only", "origin/main").returncode:
        lauf("git", "stash", "push", "-m", "vor Update gesichert")
        if lauf("git", "merge", "--ff-only", "origin/main").returncode: raise Fehler("Update fehlgeschlagen")
    return lauf("git", "rev-parse", "HEAD").stdout != vorher


def stick():
    """Aufzeichnungen und Rezepte auf den ersten eingesteckten USB-Stick kopieren."""
    nutzer = os.environ.get("USER") or HIER.owner()
    ziele = [p for b in (Path("/media") / nutzer, Path("/media"), Path("/run/media") / nutzer) if b.is_dir() for p in sorted(b.iterdir()) if os.path.ismount(p) and os.access(p, os.W_OK)]
    if not ziele: raise Fehler("Kein USB-Stick gefunden. Einstecken und ein paar Sekunden warten.")
    n = 0
    for o in (DATEN, REZEPTE):
        for d in o.glob("*.*") if o.is_dir() else ():                  # nur Inhalte, FAT-Sticks kennen keine Dateirechte
            ziel = ziele[0] / "Extruder" / o.name; ziel.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(d, ziel / d.name); n += 1
    os.sync()
    return f"{n} Dateien nach {ziele[0].name}/Extruder kopiert. Der Stick kann heraus."


def spaeter(f): threading.Timer(0.7, f).start()
ERLAUBT = re.compile(r"(MODE (STOP|MANUAL|RUN)|SPOOL [01]|ZERO|HOME|ACK|SAVE|DEFAULTS|GET|M (zug|spl|gui) -?\d{1,5}(\.\d+)?|MOVE (zug|spl|gui) -?\d{1,8} \d{1,5})")


def api(pfad, q):
    if pfad == "stopp": A.stopp()
    elif pfad == "befehl":
        if not ERLAUBT.fullmatch(q["text"]): raise Fehler("Unbekannter Befehl")
        A.befehl(q["text"], 4 if q["text"] in ("SAVE", "GET") else 2)
        if q["text"] == "DEFAULTS": A.lade_params()
    elif pfad == "setze": A.setze(q["name"], q["wert"])
    elif pfad == "ports":
        return {"ports": usb_ports(), "letzter": A.letzter}
    elif pfad == "verbinde": A.verbinde(q["port"])
    elif pfad == "trenne": A.trenne()
    elif pfad == "mittel": time.sleep(3); return A.mittel(3)
    elif pfad == "rec_start": A.rec_start(q.get("name"))
    elif pfad == "rec_stopp": A.rec_stopp()
    elif pfad == "marke": A.marke(q.get("text", ""))
    elif pfad == "prozess": A.prozess = {k: str(v)[:300] for k, v in q["werte"].items()}; A.merke()
    elif pfad == "listen":
        auf = []
        for p in sorted(DATEN.glob("*.csv"), reverse=True)[:100]:
            auf.append({"name": p.name, "kb": round(p.stat().st_size / 1024), "info": lies_json(p.with_suffix(".json"), None)})
        return {"rezepte": sorted(p.stem for p in REZEPTE.glob("*.json")), "aufnahmen": auf, "ordner": str(DATEN), "prozess": A.prozess}
    elif pfad == "rezept_speichern":
        if not A.params: raise Fehler("Bitte erst verbinden")
        schreib_json(REZEPTE / (datei(q["name"]) + ".json"), {
            "parameter": {k: A.params[k]["wert"] for k in REZEPT if k in A.params}, "prozess": A.prozess,
            "treiber": {k: A.params[k]["wert"] for k in ("zug_drv", "spl_drv", "spl_gear") if k in A.params}})
    elif pfad == "rezept_laden":
        r = lies_json(REZEPTE / (datei(q["name"]) + ".json"), None)
        if not r: raise Fehler("Rezept nicht lesbar")
        if A.verlauf and A.verlauf[-1]["mode"]: raise Fehler("Rezept bitte nur im Stillstand laden")
        for k in REZEPT:
            if k not in r["parameter"] or k not in A.params: continue
            w = r["parameter"][k]; q = A.params[k]
            for t in {"zug_max": ["zug_drv"], "zug_set": ["zug_drv"], "spl_max": ["spl_drv", "spl_gear"]}.get(k, []):
                if t in r.get("treiber", {}) and t in A.params: w *= A.params[t]["wert"] / r["treiber"][t]    # Treiber seitdem umgestellt
            A.setze(k, min(max(w, q["min"]), q["max"]))
        A.prozess = r.get("prozess", {}); A.merke()
    elif pfad == "rezept_loeschen": (REZEPTE / (datei(q["name"]) + ".json")).unlink(missing_ok=True)
    elif PI and pfad == "pi_aus": ruhe(); pi_system("aus")
    elif PI and pfad == "pi_neu": ruhe(); spaeter(lambda: os.kill(os.getpid(), signal.SIGTERM))   # systemd startet neu
    elif PI and pfad == "pi_update":
        ruhe(); neu = pi_update()
        if neu: spaeter(lambda: os.kill(os.getpid(), signal.SIGTERM))
        return {"text": "Neue Version geladen, starte neu" if neu else "Du hast schon die neueste Version"}
    elif PI and pfad == "pi_stick": return {"text": stick()}
    elif PI and pfad == "pi_zeit":
        ruhe(); t = int(datetime.strptime(q["zeit"], "%Y-%m-%dT%H:%M").timestamp())
        if not 1767222000 < t < 4102444800: raise Fehler("Das Datum ist unplausibel")
        pi_system("zeit", str(t))
    else: raise Fehler("Unbekannte Anfrage")
    return {}


class Web(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a): pass

    def antwort(self, code, body, typ="application/json; charset=utf-8", extra=()):
        if not isinstance(body, bytes): body = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code); self.send_header("Content-Type", typ); self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for k, v in extra: self.send_header(k, v)
        self.end_headers(); self.wfile.write(body)

    def lokal(self):                                                   # andere Webseiten duerfen die Maschine nicht steuern
        p = self.server.server_address[1]; erlaubt = (f"127.0.0.1:{p}", f"localhost:{p}")
        o = self.headers.get("Origin")
        return self.headers.get("Host") in erlaubt and (o is None or o.split("//")[-1] in erlaubt)

    def do_GET(self):
        if not self.lokal(): return self.antwort(403, {"fehler": "nur lokal"})
        pfad, _, q = self.path.partition("?")
        if pfad == "/": return self.antwort(200, (HIER / "web" / "index.html").read_bytes(), "text/html; charset=utf-8")
        if pfad == "/api/meta": return self.antwort(200, {"parameter": LISTE, "prozess": PROZESS, "pi": PI})
        if pfad == "/api/zustand":
            n = [int(x) for x in re.findall(r"\d+", q)] + [0, 0]
            return self.antwort(200, A.zustand(n[0], n[1]))
        if pfad.startswith("/daten/"):
            from urllib.parse import unquote
            p = DATEN / Path(unquote(pfad)).name
            if p.is_file() and p.suffix in (".csv", ".json"):
                return self.antwort(200, p.read_bytes(), "text/csv", [("Content-Disposition", "attachment")])
        self.antwort(404, {"fehler": "nicht gefunden"})

    def do_POST(self):
        n = int(self.headers.get("Content-Length") or 0); roh = self.rfile.read(min(n, 100000))
        if not self.lokal() or "json" not in (self.headers.get("Content-Type") or ""): return self.antwort(403, {"fehler": "nur lokal"})
        try: self.antwort(200, api(self.path.removeprefix("/api/"), json.loads(roh or b"{}")))
        except Fehler as e: self.antwort(400, {"fehler": str(e)})
        except (KeyError, ValueError, TypeError, OSError) as e: self.antwort(400, {"fehler": f"Ungültige Eingabe: {e}"})


class Server(ThreadingHTTPServer):
    allow_reuse_address = os.name != "nt"                              # unter Windows koennten sonst zwei Programme denselben Port belegen


def main():
    global A, PI
    ap = argparse.ArgumentParser(); ap.add_argument("--demo", action="store_true"); ap.add_argument("--http", type=int, default=8321)
    ap.add_argument("--kein-browser", action="store_true"); ap.add_argument("--pi", action="store_true", help="Raspberry Pi: von selbst verbinden, Systemseite anzeigen")
    a = ap.parse_args(); PI = a.pi

    def ende(*_): raise KeyboardInterrupt
    signal.signal(signal.SIGTERM, ende)                                # Herunterfahren und Neustart stoppen die Motoren sauber
    url = f"http://127.0.0.1:{a.http}"
    try: srv = Server(("127.0.0.1", a.http), Web)                      # vor der Anlage, damit nur ein Programm den USB-Port nimmt
    except OSError:
        print("\n*** Die Steuerung läuft schon in einem anderen Fenster. Bitte das alte schwarze Fenster schließen und neu starten. ***\n"); return
    A = Anlage(); A.auto = a.pi and not a.demo
    if a.demo: A.verbinde("demo")
    print(f"Extruder-Steuerung: {url}\nBeenden mit Strg+C (stoppt auch die Motoren)")
    if not a.kein_browser: webbrowser.open(url)
    try: srv.serve_forever()
    except KeyboardInterrupt: pass
    finally:
        if A.rec: A.rec_stopp()
        A.trenne()


if __name__ == "__main__":
    main()
