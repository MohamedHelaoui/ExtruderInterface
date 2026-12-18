"""Virtuelle Anlage zum Ausprobieren ohne Hardware. Spricht dasselbe Protokoll wie der Mega v2."""
import math, random, time
from collections import deque
from parameter import LISTE
from protokoll import pack, unpack

AX = ("zug", "spl", "gui")


class DemoMega:
    def __init__(self):
        self.p = {x["name"]: float(x["std"]) for x in LISTE}
        self.lim = {x["name"]: (x["min"], x["max"]) for x in LISTE}
        self.p["zug_spmm"] = 20.0
        self.v, self.ziel, self.pos = [0.0] * 3, [0.0] * 3, [0.0] * 3
        self.jog, self.move = [0.0] * 3, [None] * 3
        self.mode = 0; self.spool = False; self.zero = False; self.trip = False; self.dirty = False
        self.winkel = 300.0; self.gdir = 1; self.poti = 0.5
        self.d = deque([1.75] * 60, maxlen=60)
        self.out, self.t0, self.t, self.tt = [], time.time(), time.time(), 0
        self.say("ID EXTRUDER 2.0-DEMO")

    def say(self, s): self.out.append(pack(s))

    def readline(self):
        self.step()
        if self.out: return self.out.pop(0)
        time.sleep(0.01); return b""

    def write(self, b):
        for l in b.decode().splitlines():
            m = unpack(l)
            if m: self.cmd(m.split())

    def close(self): pass

    def cmd(self, w):
        c, e = w[0], None
        still = self.mode == 0 and not any(self.v)
        if c == "PING": return
        if c == "HELLO": return self.say("ID EXTRUDER 2.0-DEMO")
        if c == "STOP": self.mode, self.spool, self.v, self.ziel, self.move = 0, False, [0.0] * 3, [0.0] * 3, [None] * 3
        elif c == "GET":
            for n, v in self.p.items(): self.say(f"P {n} {v:.4f} {self.lim[n][0]} {self.lim[n][1]}")
        elif c == "SET":
            n, v = w[1], float(w[2]); lo, hi = self.lim[n]
            if not lo <= v <= hi: e = "ausserhalb der Grenzen"
            elif (n in ("zug_dir", "gui_dir") or n.endswith(("_spmm", "_spr", "_drv", "_gear"))) and not still: e = "nur im Stillstand"
            elif n == "dan_min" and v > self.p["dan_max"] - 5: e = "dan_min muss unter dan_max liegen"
            elif n == "dan_max" and v < self.p["dan_min"] + 5: e = "dan_max muss ueber dan_min liegen"
            else:
                for a, l in (("zug_drv", ("zug_spmm", "zug_max", "zug_acc", "zug_set")), ("spl_drv", ("spl_spr", "spl_max", "spl_acc")), ("spl_gear", ("spl_spr", "spl_max", "spl_acc")), ("gui_drv", ("gui_spmm", "gui_max", "gui_acc"))):
                    if n == a:
                        for k in l: self.p[k] = min(max(self.p[k] * v / self.p[n], self.lim[k][0]), self.lim[k][1])
                self.p[n] = v; self.dirty = True; return self.say(f"OK SET {n} {v:.4f}")
        elif c in ("SAVE", "DEFAULTS"):
            if not still: e = "nur im Stillstand"
            else:
                if c == "DEFAULTS": self.p = {x["name"]: float(x["std"]) for x in LISTE}
                self.dirty = c == "DEFAULTS"
        elif c == "MODE":
            if w[1] == "STOP": self.mode, self.spool, self.ziel, self.move = 0, False, [0.0] * 3, [None] * 3
            elif w[1] == "RUN": self.mode = 2; self.spool = False
            elif not still and self.mode != 1: e = "erst stoppen"
            else: self.mode = 1
        elif c == "SPOOL":
            if w[1] == "0": self.spool = False
            elif self.mode != 2: e = "nur im Betrieb"
            elif not self.zero: e = "Guide Null fehlt"
            else: self.spool = True
        elif c in ("M", "MOVE"):
            i = AX.index(w[1])
            if self.mode != 1: e = "nur im Einzelbetrieb"
            elif c == "M":
                self.ziel[i], self.jog[i] = float(w[2]), time.time(); return
            else: self.move[i] = [self.pos[i] + int(w[2]), abs(float(w[3]))]
        elif c == "ZERO": self.pos[2] = 0.0; self.zero = True; self.gdir = 1
        elif c == "HOME":
            if not self.zero: e = "Guide Null fehlt"
            elif self.spool: e = "erst Spule ausschalten"
            else: self.move[2] = [round(self.p["gui_start"] * self.p["gui_spmm"]), self.p["gui_max"]]
        elif c == "ACK": self.trip = False
        self.say(f"ERR {c} {e}" if e else f"OK {c}")

    def step(self):
        now = time.time(); dt = now - self.t
        if dt < 0.02: return
        dt = min(dt, 0.2); self.t = now; p = self.p
        if self.mode == 2:
            self.ziel[0] = p["zug_set"] if p["zug_src"] > 0.5 else self.poti * p["zug_max"]
            if self.spool:
                a = min(max(self.winkel, p["dan_min"]), p["dan_max"])
                self.ziel[1] = p["spl_max"] * (p["dan_max"] - a) / (p["dan_max"] - p["dan_min"])
                x = self.pos[2] / p["gui_spmm"] - p["gui_start"]
                self.gdir = -1 if x >= p["gui_width"] else 1 if x <= 0 else self.gdir
                self.ziel[2] = self.gdir * self.v[1] / p["spl_spr"] * p["gui_pitch"] * p["gui_spmm"]
            else: self.ziel[1] = self.ziel[2] = 0.0
        for i, a in enumerate(AX):
            if self.mode == 1 and not self.move[i] and now - self.jog[i] > 0.6: self.ziel[i] = 0.0
            if self.move[i]:
                z, v = self.move[i]; r = z - self.pos[i]
                if abs(r) <= v * dt:
                    self.pos[i] = float(z); self.v[i] = self.ziel[i] = 0.0; self.move[i] = None
                    self.say(f"EV MOVE {a} {round(z)}"); continue
                self.v[i] = math.copysign(v, r)
            else:
                z = min(max(self.ziel[i], -p[a + "_max"]), p[a + "_max"]); d = p[a + "_acc"] * dt
                self.v[i] += min(max(z - self.v[i], -d), d)
            self.pos[i] += self.v[i] * dt
        # Physik: Massenbilanz d ~ 1/sqrt(v), Messuhr ca. 6 s spaeter; Filamentlaenge zwischen Zug und Spule
        v_zug = self.v[0] / 20.0; v_spl = self.v[1] / p["spl_spr"] * math.pi * 170
        if self.mode == 2:
            self.winkel += (v_spl - v_zug) * dt * 0.25 if self.spool else (300 - self.winkel) * dt
            self.winkel = min(max(self.winkel, 235), 372)
        if now - self.tt >= 0.1:
            self.tt = now; t = now - self.t0
            self.d.append(min(1.9, 1.75 * math.sqrt(37.5 / max(v_zug, 13)) * (1 + 0.008 * math.sin(t / 9)) if v_zug > 1 else 1.75))
            d = round(self.d[0] + random.gauss(0, 0.004), 3); dk = d * p["dia_scale"] + p["dia_off"]
            fl = (16 if not self.zero else 0) | (32 if self.dirty else 0) | (4 if self.trip else 0)
            self.say(f"T,{int(t*1000)},{self.mode},{int(self.spool)},{self.v[0]:.0f},{self.v[1]:.0f},{self.v[2]:.0f},"
                     f"{self.pos[0]:.0f},{self.pos[1]:.0f},{self.pos[2]:.0f},{self.winkel+random.gauss(0,.15):.2f},{d:.3f},{dk:.4f},{self.poti:.3f},{fl},{int(t*4)}")
