/* ============================================================================
   EXTRUDER MEGA  v2
   - Schritte kommen aus einem Timer-Interrupt: Display, I2C und USB bremsen
     die Motoren nicht mehr.
   - Alle Motoren einzeln ueber USB ansteuerbar, alle Parameter per USB lesbar.
   - Sensorfehler und verlorene Verbindung fuehren zum Stopp statt zu Vollgas.
   - Noch OHNE Durchmesser-PID (kommt als letzter Schritt).

   Pins wie in v1 und im Schaltplan (24.10.2026).
   Bibliotheken: LiquidCrystal_I2C (dieselbe wie in v1), Wire, EEPROM.

   PROTOKOLL  115200 Baud, eine Zeile pro Nachricht, am Ende optional *HH
              (HH = XOR aller Zeichen davor, hexadezimal).
     HELLO                  -> ID EXTRUDER <version>
     PING                   Lebenszeichen vom PC (keine Antwort)
     GET                    -> P <name> <wert> <min> <max> ... , OK GET
     SET <name> <wert>      -> OK SET <name> <wert>
     SAVE / DEFAULTS        EEPROM schreiben / Standardwerte laden
     MODE STOP|MANUAL|RUN   STOP faehrt mit Rampe herunter
     STOP                   sofort anhalten, ohne Rampe
     SPOOL 0|1              Spule + Guide im Betrieb aus/an
     M <zug|spl|gui> <schritte/s>       Einzelbetrieb, muss alle <0,6 s wiederholt werden
     MOVE <zug|spl|gui> <schritte> <schritte/s>   genaue Strecke -> EV MOVE <achse> <pos>
     ZERO                   Guide-Position = 0, bleibt auch nach dem Ausschalten gespeichert
     HOME                   Guide zum Startpunkt fahren (gui_start, normalerweise 0)
     ACK                    Fehler quittieren
   Messwerte (10x pro Sekunde):
     T,ms,modus,spule,vZug,vSpl,vGui,posZug,posSpl,posGui,winkel,dRoh,d,poti,flags,knopf
   ========================================================================== */
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <EEPROM.h>
#include <math.h>

#define FW_VERSION "2.3"

// ---------------- Adressen und Pins ----------------
#define UNO_ADDR     0x08
#define LCD_ADDR     0x27
#define AS5600_ADDR  0x36
#define AS5600_STATUS 0x0B
#define AS5600_RAW    0x0C

const uint8_t ENC_CLK = 46, ENC_SW = 43, ENC_CT = 40, POTI_PIN = A1;
LiquidCrystal_I2C lcd(LCD_ADDR, 20, 4);

// ---------------- Parameter ----------------
struct Param { const char *name; float def, lo, hi; bool live; };   // live = im Betrieb aenderbar
enum { ZUG_MAX, ZUG_ACC, ZUG_DIR, ZUG_SPMM, ZUG_SRC, ZUG_SET,
       SPL_MAX, SPL_ACC, SPL_DIR, SPL_SPR,
       GUI_MAX, GUI_ACC, GUI_DIR, GUI_SPMM, GUI_WIDTH, GUI_PITCH,
       DAN_MIN, DAN_MAX, DAN_FILT,
       DIA_SET, DIA_TOL, DIA_OFF, DIA_SCALE, DIA_LO, DIA_HI,
       COM_STOP,
       ENC_STEPS, ENC_FILT, ENC_DIR, ENC_INC,      // neue Parameter immer HINTEN anfuegen (EEPROM)
       ZUG_DRV, SPL_DRV, GUI_DRV, SPL_GEAR, GUI_START,
       NPAR };
const Param PAR[NPAR] = {
  {"zug_max",   1500,    50,  8000, true },   // Schritte/s
  {"zug_acc",    500,    20, 50000, true },   // Schritte/s^2
  {"zug_dir",      0,     0,     1, false},
  {"zug_spmm",     0,     0, 10000, false},   // Schritte pro mm Filament, 0 = nicht kalibriert
  {"zug_src",      0,     0,     1, true },   // 0 = Poti, 1 = PC
  {"zug_set",      0,     0,  8000, true },   // Sollwert vom PC, Schritte/s
  {"spl_max",   4000,    50,  8000, true },
  {"spl_acc",   2000,    20, 50000, true },
  {"spl_dir",      0,     0,     1, true },   // im Betrieb: bremst erst auf 0, dann Wechsel
  {"spl_spr",  16000,   200,200000, false},   // Schritte pro Spulenumdrehung
  {"gui_max",   5000,    50,  8000, true },
  {"gui_acc",   5000,    20, 50000, true },
  {"gui_dir",      0,     0,     1, false},
  {"gui_spmm",799.54,     1, 20000, false},   // Schritte pro mm (v1: 6400 Schritte, 0.022235 mm/Grad)
  {"gui_width",   45,     1,   300, true },   // mm
  {"gui_pitch", 1.75,   0.1,    10, true },   // mm Vorschub pro Spulenumdrehung
  {"dan_min",    250,     0,   720, true },   // Grad: Spule laeuft mit spl_max
  {"dan_max",    359,     0,   720, true },   // Grad: Spule steht
  {"dan_filt", 0.10,      0,     5, true },   // s
  {"dia_set",   1.75,   0.5,     5, true },   // mm
  {"dia_tol",   0.05, 0.005,     1, true },   // mm
  {"dia_off",      0,    -5,     5, true },   // mm
  {"dia_scale",    1,   0.5,     2, true },
  {"dia_lo",     0.5,    -1,     5, true },   // plausibler Bereich
  {"dia_hi",     3.5,   0.1,    12, true },
  {"com_stop",     1,     0,     1, true },   // 1 = stoppen, wenn der PC wegfaellt
  {"enc_steps",    4,     1,    40, true },   // Signalwechsel pro Menueschritt, groesser = unempfindlicher
  {"enc_filt",     2,     1,    20, true },   // ms, so lange muss das Signal stabil sein
  {"enc_dir",      0,     0,     1, true },
  {"enc_inc",     50,     1,   500, true },   // Schritte/s pro Menueschritt beim Verstellen
  {"zug_drv",   1600,   200, 51200, false},   // Schritte pro Motorumdrehung laut DIP-Schalter.
  {"spl_drv",   3200,   200, 51200, false},   // Aendern rechnet alle abhaengigen Werte um (cmdScale).
  {"gui_drv",   6400,   200, 51200, false},
  {"spl_gear",     5,   0.1,   200, false},   // Getriebe der Spule
  {"gui_start",    0,   -50,   300, true },   // mm, Beginn der Wicklung relativ zum Nullpunkt
};
float P[NPAR];

// v1 benutzt die EEPROM-Adressen 0..27. v2 liegt dahinter, v1 bleibt also wieder aufspielbar.
const int EE_BASE = 100;
const uint16_t EE_MAGIC = 0xE300 | NPAR;          // unteres Byte = Anzahl gespeicherter Parameter

// ---------------- Achsen ----------------
enum { ZUG, SPU, GUI, NAX };
const char *AXN[NAX] = {"zug", "spl", "gui"};
struct Axis {
  uint8_t stepPin, dirPin; bool fwdHigh;          // fwdHigh: DIR-Pegel fuer vorwaerts bei dir=0
  volatile uint8_t *port; uint8_t mask;
  volatile uint32_t inc, phase;
  volatile long pos, left;                        // left: Restschritte, 0 = ohne Grenze
  volatile int8_t sgn;
  float v, target, moveV;                         // Schritte/s
  bool moving; unsigned long jogMs;
  bool inv;                                       // aktuell geltende Umkehr der Drehrichtung
};
// Typen muessen vor der ersten Funktion stehen (Arduino IDE erzeugt dort die Prototypen)
struct PosRec { uint16_t seq; long pos; uint8_t ok, sum; };   // gespeicherte Guide-Position
Axis ax[NAX] = { {7, 9, false}, {47, 3, false}, {4, 5, true} };

const uint32_t TICK_HZ = 20000UL;
volatile uint16_t loopAge = 0;

// Drehknopf: jede ms abgetastet, beide Spuren ausgewertet. Prellen hebt sich dabei auf.
volatile uint8_t *encPortA, *encPortB; uint8_t encMaskA, encMaskB;
volatile int encCount = 0; volatile uint8_t encFilt = 2;
void sampleEncoder() {
  static const int8_t T[16] = {0,-1,1,0, 1,0,0,-1, -1,0,0,1, 0,1,-1,0};   // [alt<<2 | neu], rechts = 3-1-0-2-3
  static uint8_t cur = 3, cand = 3, n = 0;
  uint8_t s = (*encPortA & encMaskA ? 2 : 0) | (*encPortB & encMaskB ? 1 : 0);
  if (s != cand) { cand = s; n = 0; }
  if (n < 255) n++;
  if (n >= encFilt && s != cur) { encCount += T[cur << 2 | s]; cur = s; }
}

ISR(TIMER1_COMPA_vect) {
  static uint8_t ms = 0;
  if (++ms >= TICK_HZ / 1000) { ms = 0; sampleEncoder(); }
  bool dead = loopAge > TICK_HZ;                  // Hauptschleife haengt > 1 s: keine Schritte mehr
  if (!dead) loopAge++;
  for (uint8_t i = 0; i < NAX; i++) {
    Axis &a = ax[i];
    *a.port &= ~a.mask;
    uint32_t inc = a.inc;
    if (!inc || dead) continue;
    a.phase += inc;
    if (a.phase < inc) {
      *a.port |= a.mask;
      a.pos += a.sgn;
      if (a.left && --a.left == 0) a.inc = 0;
    }
  }
}

long atomicLong(volatile long &x) { noInterrupts(); long v = x; interrupts(); return v; }
void setInc(Axis &a, uint32_t inc) { noInterrupts(); a.inc = inc; interrupts(); }

void sendLine(const char *s);

// ---------------- Zustand ----------------
enum Mode { M_STOP, M_MANUAL, M_RUN };
Mode mode = M_STOP;
bool spoolOn = false, guideZeroed = false, startedByPc = false, lcdDirty = false;
int8_t guideDirSign = 1;

enum { F_DANCER = 1, F_DIA = 2, F_SPOOL_TRIP = 4, F_LINK_TRIP = 8, F_NOT_ZEROED = 16, F_UNSAVED = 32, F_MAGNET = 64, F_POS_MEM = 128 };
bool dancerBad = true, diaBad = true, magnetBad = false, spoolTrip = false, linkTrip = false, unsaved = false;
uint8_t dancerErr = 0, diaErr = 0;
float angle = 0, angleF = 0, diaRaw = 0, dia = 0, poti = 0;
bool angleInit = false;
unsigned long lastPc = 0;

void hardStop() {
  for (uint8_t i = 0; i < NAX; i++) {
    noInterrupts(); ax[i].inc = 0; ax[i].left = 0; interrupts();
    ax[i].v = ax[i].target = 0; ax[i].moving = false;
  }
  mode = M_STOP; spoolOn = false;
}
void softStop() {
  mode = M_STOP; spoolOn = false;
  for (uint8_t i = 0; i < NAX; i++) {
    if (ax[i].moving) { noInterrupts(); ax[i].left = 0; interrupts(); ax[i].moving = false; }
    ax[i].target = 0;
  }
}
bool standing() { return ax[0].v == 0 && ax[1].v == 0 && ax[2].v == 0; }

// ---------------- EEPROM ----------------
uint16_t parSum(uint8_t n) {
  uint16_t s = 0xA5A5; const uint8_t *b = (const uint8_t *)P;
  for (unsigned i = 0; i < n * sizeof(float); i++) s = (s << 1 | s >> 15) ^ b[i];
  return s;
}
void loadDefaults() { for (uint8_t i = 0; i < NPAR; i++) P[i] = PAR[i].def; }
void saveParams() {
  EEPROM.put(EE_BASE, EE_MAGIC);
  for (uint8_t i = 0; i < NPAR; i++) { EEPROM.put(EE_BASE + 4 + i * 4, P[i]); loopAge = 0; }
  EEPROM.put(EE_BASE + 2, parSum(NPAR));
  unsaved = lcdDirty = false;
}
void loadParams() {
  uint16_t m, s; EEPROM.get(EE_BASE, m); EEPROM.get(EE_BASE + 2, s);
  // Aeltere Speicherstaende haben weniger Parameter: deren Werte behalten, neue auf Standard
  uint8_t n = m == 0xE202 ? 26 : (m >> 8) == 0xE3 ? (m & 0xFF) : 0;
  loadDefaults();
  if (n == 0 || n > NPAR) return;
  for (uint8_t i = 0; i < n; i++) EEPROM.get(EE_BASE + 4 + i * 4, P[i]);
  bool ok = s == parSum(n);
  for (uint8_t i = 0; ok && i < n; i++) ok = (P[i] >= PAR[i].lo && P[i] <= PAR[i].hi);
  if (!ok) loadDefaults();
}

// ---------------- Guide-Position ueber das Ausschalten hinweg merken ----------------
// Ringspeicher mit 64 Plaetzen, damit keine EEPROM-Zelle verschleisst. Vor jeder Fahrt wird "ungueltig"
// eingetragen, nach 2 s Stillstand die Position. Strom weg waehrend der Fahrt = Nullpunkt neu setzen.
const int EE_POS = 512; const uint8_t POS_SLOTS = 64;
uint8_t posSlot = 0; uint16_t posSeq = 0; bool posValid = false, posRestored = false;

uint8_t recSum(const PosRec &r) { return 0x5A ^ (r.seq & 255) ^ (r.seq >> 8) ^ (r.pos & 255) ^ (r.pos >> 8 & 255) ^ (r.pos >> 16 & 255) ^ (r.pos >> 24 & 255) ^ r.ok; }
void writePos(bool ok) {
  PosRec r; r.seq = ++posSeq; r.pos = atomicLong(ax[GUI].pos); r.ok = ok; r.sum = recSum(r);
  posSlot = (posSlot + 1) % POS_SLOTS;
  EEPROM.put(EE_POS + posSlot * (int)sizeof(PosRec), r);
  posValid = ok;
}
void loadPos() {
  PosRec r, best; bool any = false;
  for (uint8_t i = 0; i < POS_SLOTS; i++) {
    EEPROM.get(EE_POS + i * (int)sizeof(PosRec), r);
    if (r.sum != recSum(r) || r.ok > 1) continue;
    if (!any || (int16_t)(r.seq - best.seq) > 0) { best = r; posSlot = i; any = true; }
  }
  if (!any) return;
  posSeq = best.seq; posValid = best.ok;
  if (best.ok) { ax[GUI].pos = best.pos; guideZeroed = posRestored = true; }
}
void trackPos() {
  static unsigned long still = 0;
  if (ax[GUI].v != 0 || ax[GUI].moving) { still = millis(); if (posValid) writePos(false); }
  else if (guideZeroed && !posValid && millis() - still > 2000) writePos(true);
}
void forgetZero() { guideZeroed = posRestored = false; if (posValid) writePos(false); }

// ---------------- Sensoren ----------------
bool i2cRead(uint8_t adr, uint8_t reg, uint8_t *buf, uint8_t n) {
  Wire.beginTransmission(adr); Wire.write(reg);
  if (Wire.endTransmission() != 0) return false;
  if (Wire.requestFrom(adr, n) != n) return false;
  for (uint8_t i = 0; i < n; i++) buf[i] = Wire.read();
  return true;
}

// Winkel so legen, dass der Arbeitsbereich nicht bei 360/0 Grad zerschnitten wird
float unwrapAngle(float a) {
  float mid = (P[DAN_MIN] + P[DAN_MAX]) / 2;
  while (a < mid - 180) a += 360;
  while (a >= mid + 180) a -= 360;
  return a;
}

void readDancer(float dt) {
  uint8_t b[2];
  if (i2cRead(AS5600_ADDR, AS5600_RAW, b, 2)) {
    dancerErr = 0; dancerBad = false;
    angle = unwrapAngle((((b[0] & 0x0F) << 8) | b[1]) * 360.0 / 4096.0);
    if (!angleInit) { angleF = angle; angleInit = true; }
    float k = P[DAN_FILT] > 0 ? dt / (P[DAN_FILT] + dt) : 1;
    angleF += k * (angle - angleF);
  } else if (dancerErr < 255 && ++dancerErr >= 5) {            // 5 x 20 ms
    dancerBad = true; angleInit = false;
  }
}

void readMagnet() {
  uint8_t s;
  if (i2cRead(AS5600_ADDR, AS5600_STATUS, &s, 1)) magnetBad = !(s & 0x20);
}

// Der Uno schickt z.B. "+1.750mm". "ERR" oder Muell zaehlt als Fehler.
void readDiameter() {
  char b[9]; uint8_t n = Wire.requestFrom((uint8_t)UNO_ADDR, (uint8_t)8), i = 0;
  while (Wire.available() && i < 8) b[i++] = Wire.read();
  b[i] = 0;
  bool ok = n == 8 && (b[0] == '+' || b[0] == '-') && isdigit((uint8_t)b[1]) && strchr(b, '.');
  if (ok) {
    diaErr = 0; diaBad = false;
    diaRaw = atof(b);
    dia = diaRaw * P[DIA_SCALE] + P[DIA_OFF];
    if (dia < P[DIA_LO] || dia > P[DIA_HI]) diaBad = true;
  } else if (diaErr < 255 && ++diaErr >= 5) diaBad = true;     // 5 x 200 ms
}

// ---------------- Regelung, alle 10 ms ----------------
void applySpeed(uint8_t i, float dt) {
  Axis &a = ax[i];
  const uint8_t pMax[] = {ZUG_MAX, SPL_MAX, GUI_MAX}, pAcc[] = {ZUG_ACC, SPL_ACC, GUI_ACC}, pDir[] = {ZUG_DIR, SPL_DIR, GUI_DIR};
  float acc = P[pAcc[i]], lim = P[pMax[i]];

  if (a.moving) {
    long left = atomicLong(a.left);
    if (left == 0) {
      a.moving = false; a.v = a.target = 0; setInc(a, 0);
      if (i == GUI) posRestored = false;
      char s[40]; snprintf(s, sizeof s, "EV MOVE %s %ld", AXN[i], atomicLong(a.pos)); sendLine(s);
      return;
    }
    float brake = sqrt(2 * acc * left);                         // Bremsweg einhalten
    float s = min(fabs(a.moveV), max(brake, 40.0f));
    a.target = a.moveV > 0 ? s : -s;
  }
  float t = constrain(a.target, -lim, lim), dv = acc * dt;
  bool inv = P[pDir[i]] > 0.5;
  if (inv != a.inv) { if (a.v == 0) a.inv = inv; else t = 0; }   // Richtungswechsel nur im Stillstand der Achse
  if (a.v < t) a.v = min(t, a.v + dv); else a.v = max(t, a.v - dv);

  int8_t sg = a.v > 0 ? 1 : (a.v < 0 ? -1 : a.sgn);
  bool flip = sg != a.sgn;
  if (flip) { setInc(a, 0); noInterrupts(); a.sgn = sg; interrupts(); }
  digitalWrite(a.dirPin, ((sg > 0) == a.fwdHigh) != a.inv ? HIGH : LOW);
  if (!flip) setInc(a, (uint32_t)(fabs(a.v) * (4294967296.0 / TICK_HZ)));   // nach Richtungswechsel erst im naechsten Takt
}

void control(float dt) {
  unsigned long now = millis();
  bool link = now - lastPc < 2000;

  if (!link) {
    if (mode == M_MANUAL) { hardStop(); linkTrip = true; }
    else if (mode == M_RUN && startedByPc && P[COM_STOP] > 0.5) { softStop(); linkTrip = true; }
  }

  if (mode == M_MANUAL) {
    for (uint8_t i = 0; i < NAX; i++)
      if (!ax[i].moving && now - ax[i].jogMs > 600) ax[i].target = 0;
  } else if (mode == M_RUN) {
    ax[ZUG].target = P[ZUG_SRC] > 0.5 ? P[ZUG_SET] : poti * P[ZUG_MAX];
    if (spoolOn && dancerBad) { spoolOn = false; spoolTrip = true; }
    if (spoolOn) {
      float a = constrain(angleF, P[DAN_MIN], P[DAN_MAX]);
      ax[SPU].target = P[SPL_MAX] * (P[DAN_MAX] - a) / (P[DAN_MAX] - P[DAN_MIN]);
      float pos = atomicLong(ax[GUI].pos) / P[GUI_SPMM];
      pos -= P[GUI_START];
      if (pos >= P[GUI_WIDTH]) guideDirSign = -1; else if (pos <= 0) guideDirSign = 1;
      ax[GUI].target = guideDirSign * ax[SPU].v / P[SPL_SPR] * P[GUI_PITCH] * P[GUI_SPMM];
    } else ax[SPU].target = ax[GUI].target = 0;
  }
  for (uint8_t i = 0; i < NAX; i++) applySpeed(i, dt);
}

// ---------------- Befehle (von USB und vom Drehknopf) ----------------
const char *cmdRun(bool byPc) {
  if (mode == M_MANUAL && !standing()) return "Motoren laufen noch";
  if (mode == M_RUN) return 0;
  linkTrip = false; startedByPc = byPc; spoolOn = false; mode = M_RUN;
  return 0;
}
const char *cmdSpool(bool on) {
  if (!on) { spoolOn = false; return 0; }
  if (mode != M_RUN) return "nur im Betrieb";
  if (dancerBad) return "Winkelsensor antwortet nicht";
  if (!guideZeroed) return "Guide Null fehlt";
  if (ax[GUI].moving) return "Guide faehrt noch";
  spoolTrip = false; spoolOn = true;
  return 0;
}
const char *cmdZero() {
  if (ax[GUI].v != 0 || ax[GUI].moving) return "Guide laeuft";
  noInterrupts(); ax[GUI].pos = 0; interrupts();
  guideZeroed = true; posRestored = false; guideDirSign = 1;
  writePos(true);
  return 0;
}
const char *cmdHome() {
  if (!guideZeroed) return "Guide Null fehlt";
  if (spoolOn) return "erst Spule ausschalten";
  if (ax[GUI].v != 0 || ax[GUI].moving) return "Guide laeuft";
  long d = lround(P[GUI_START] * P[GUI_SPMM]) - atomicLong(ax[GUI].pos);
  guideDirSign = 1;
  if (d == 0) { posRestored = false; return 0; }
  noInterrupts(); ax[GUI].left = labs(d); interrupts();
  ax[GUI].moveV = d > 0 ? P[GUI_MAX] : -P[GUI_MAX]; ax[GUI].moving = true;
  return 0;
}
// Treiber oder Getriebe umgestellt: abhaengige Werte so umrechnen, dass sich die Maschine gleich schnell bewegt.
const char *cmdScale(uint8_t i, float v) {
  static const uint8_t Z[] = {ZUG_SPMM, ZUG_MAX, ZUG_ACC, ZUG_SET}, S[] = {SPL_SPR, SPL_MAX, SPL_ACC}, G[] = {GUI_SPMM, GUI_MAX, GUI_ACC};
  const uint8_t *l = i == ZUG_DRV ? Z : i == GUI_DRV ? G : S; uint8_t n = i == ZUG_DRV ? 4 : 3;
  float f = v / P[i], first = P[l[0]] * f;
  if (first < PAR[l[0]].lo || first > PAR[l[0]].hi) return "Kalibrierwert waere ausserhalb";
  P[l[0]] = first;
  for (uint8_t k = 1; k < n; k++) P[l[k]] = constrain(P[l[k]] * f, PAR[l[k]].lo, PAR[l[k]].hi);
  if (i == GUI_DRV && guideZeroed) { long p = lround(atomicLong(ax[GUI].pos) * f); noInterrupts(); ax[GUI].pos = p; interrupts(); writePos(true); }
  return 0;
}
const char *cmdSet(uint8_t i, float v) {
  if (isnan(v) || v < PAR[i].lo || v > PAR[i].hi) return "ausserhalb der Grenzen";
  if (!PAR[i].live && !(mode == M_STOP && standing())) return "nur im Stillstand";
  if (i == DAN_MIN && v > P[DAN_MAX] - 5) return "dan_min muss unter dan_max liegen";
  if (i == DAN_MAX && v < P[DAN_MIN] + 5) return "dan_max muss ueber dan_min liegen";
  if (i == DAN_MIN || i == DAN_MAX) angleInit = false;
  if ((i >= ZUG_DRV && i <= SPL_GEAR) && v != P[i]) { const char *e = cmdScale(i, v); if (e) return e; }
  if (P[i] != v) { unsaved = true; if (i == GUI_DIR) forgetZero(); }   // Richtung gedreht: Nullpunkt ungueltig
  P[i] = v;
  return 0;
}

// ---------------- USB ----------------
void sendLine(const char *s) {
  uint8_t c = 0; for (const char *p = s; *p; p++) c ^= *p;
  char e[4]; snprintf(e, sizeof e, "*%02X", c);
  Serial.print(s); Serial.println(e);
}
void reply(const char *cmd, const char *err) {
  char s[80]; snprintf(s, sizeof s, err ? "ERR %s %s" : "OK %s", cmd, err); sendLine(s);
}
int8_t axisIdx(const char *s) {
  for (uint8_t i = 0; s && i < NAX; i++) if (!strcmp(s, AXN[i])) return i;
  return -1;
}

void handleLine(char *l) {
  char *star = strchr(l, '*');
  if (star) {
    uint8_t c = 0; for (char *p = l; p < star; p++) c ^= *p;
    if (c != (uint8_t)strtoul(star + 1, 0, 16)) { sendLine("ERR ? Pruefsumme"); return; }
    *star = 0;
  }
  char *c = strtok(l, " "), *a = strtok(0, " "), *b = strtok(0, " "), *d = strtok(0, " ");
  if (!c) return;
  lastPc = millis();

  if (!strcmp(c, "PING")) return;
  if (!strcmp(c, "STOP")) { hardStop(); reply(c, 0); }
  else if (!strcmp(c, "HELLO")) sendLine("ID EXTRUDER " FW_VERSION);
  else if (!strcmp(c, "GET")) {
    char s[80], v[16], lo[16], hi[16];
    for (uint8_t i = 0; i < NPAR; i++) {
      dtostrf(P[i], 1, 4, v); dtostrf(PAR[i].lo, 1, 3, lo); dtostrf(PAR[i].hi, 1, 3, hi);
      snprintf(s, sizeof s, "P %s %s %s %s", PAR[i].name, v, lo, hi); sendLine(s);
    }
    reply(c, 0);
  }
  else if (!strcmp(c, "SET") && a && b) {
    int8_t k = -1; for (uint8_t i = 0; i < NPAR; i++) if (!strcmp(a, PAR[i].name)) k = i;
    char *end; float v = strtod(b, &end);
    const char *e = k < 0 ? "unbekannter Parameter" : (*end ? "keine Zahl" : cmdSet(k, v));
    if (e) reply(c, e);
    else { char s[60], t[16]; dtostrf(P[k], 1, 4, t); snprintf(s, sizeof s, "OK SET %s %s", a, t); sendLine(s); }
  }
  else if (!strcmp(c, "SAVE") || !strcmp(c, "DEFAULTS")) {
    if (mode != M_STOP || !standing()) { reply(c, "nur im Stillstand"); return; }
    if (c[0] == 'S') saveParams(); else { loadDefaults(); unsaved = true; angleInit = false; forgetZero(); }
    reply(c, 0);
  }
  else if (!strcmp(c, "MODE") && a) {
    const char *e = 0;
    if (!strcmp(a, "STOP")) softStop();
    else if (!strcmp(a, "RUN")) e = cmdRun(true);
    else if (!strcmp(a, "MANUAL")) {
      if (mode == M_RUN || !standing()) e = "erst stoppen"; else { mode = M_MANUAL; linkTrip = false; }
    } else e = "unbekannt";
    reply(c, e);
  }
  else if (!strcmp(c, "SPOOL") && a) reply(c, cmdSpool(a[0] == '1'));
  else if (!strcmp(c, "M") && a && b) {
    int8_t i = axisIdx(a); float v = atof(b);
    if (i < 0 || isnan(v)) { reply(c, "Achse/Wert"); return; }
    if (mode != M_MANUAL) { reply(c, "nur im Einzelbetrieb"); return; }
    if (!ax[i].moving) { ax[i].target = v; ax[i].jogMs = millis(); }
  }
  else if (!strcmp(c, "MOVE") && a && b && d) {
    int8_t i = axisIdx(a); long n = atol(b); float v = fabs(atof(d));
    if (i < 0 || n == 0 || !(v >= 1)) { reply(c, "Achse/Wert"); return; }
    if (mode != M_MANUAL) { reply(c, "nur im Einzelbetrieb"); return; }
    if (ax[i].v != 0 || ax[i].moving) { reply(c, "Motor laeuft noch"); return; }
    noInterrupts(); ax[i].left = labs(n); interrupts();
    ax[i].moveV = n > 0 ? v : -v; ax[i].moving = true;
    reply(c, 0);
  }
  else if (!strcmp(c, "ZERO")) reply(c, cmdZero());
  else if (!strcmp(c, "HOME")) reply(c, cmdHome());
  else if (!strcmp(c, "ACK")) { spoolTrip = linkTrip = false; reply(c, 0); }
  else reply(c, "unbekannter Befehl");
}

void pollSerial() {
  static char buf[64]; static uint8_t n = 0; static bool over = false;
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\n' || c == '\r') {
      if (n && !over) { buf[n] = 0; handleLine(buf); }
      n = 0; over = false;
    } else if (n < sizeof(buf) - 1) buf[n++] = c; else over = true;
  }
}

uint8_t flags() {
  return (dancerBad ? F_DANCER : 0) | (diaBad ? F_DIA : 0) | (spoolTrip ? F_SPOOL_TRIP : 0) | (linkTrip ? F_LINK_TRIP : 0)
       | (guideZeroed ? 0 : F_NOT_ZEROED) | (unsaved ? F_UNSAVED : 0) | (magnetBad ? F_MAGNET : 0)
       | (posRestored ? F_POS_MEM : 0);
}
int encoder() { noInterrupts(); int v = encCount; interrupts(); return v; }
void telemetry() {
  char s[150], an[12], dr[12], di[12], po[8];
  dtostrf(angleF, 1, 2, an); dtostrf(diaRaw, 1, 3, dr); dtostrf(dia, 1, 4, di); dtostrf(poti, 1, 3, po);
  snprintf(s, sizeof s, "T,%lu,%d,%d,%ld,%ld,%ld,%ld,%ld,%ld,%s,%s,%s,%s,%u,%d", millis(), (int)mode, (int)spoolOn,
           lround(ax[ZUG].v), lround(ax[SPU].v), lround(ax[GUI].v),
           atomicLong(ax[ZUG].pos), atomicLong(ax[SPU].pos), atomicLong(ax[GUI].pos), an, dr, di, po, flags(), encoder());
  sendLine(s);
}

// ---------------- Display + Drehknopf ----------------
// Pro Schleifendurchlauf wird hoechstens EIN Zeichen uebertragen.
char want[4][21], have[4][21];
void lcdLine(uint8_t r, const char *s) {
  uint8_t i = 0; for (; s[i] && i < 20; i++) want[r][i] = s[i];
  for (; i < 20; i++) want[r][i] = ' ';
}
void lcdPump() {
  static uint8_t k = 0, curR = 255, curC = 0;
  for (uint8_t n = 0; n < 80; n++) {
    uint8_t r = k / 20, c = k % 20; k = (k + 1) % 80;
    if (want[r][c] != have[r][c]) {
      if (r != curR || c != curC) lcd.setCursor(c, r);
      lcd.write((uint8_t)want[r][c]); have[r][c] = want[r][c];
      curR = r; curC = c + 1; return;
    }
  }
}

enum { I_RUN, I_SPOOL, I_ZERO, I_ZMAX, I_ZDIR, I_SMAX, I_SDIR, NITEM };
uint8_t item = 0; bool editing = false; const char *msg = 0; unsigned long msgMs = 0;

void itemText(uint8_t i, char *s) {
  char m = i == item ? (editing ? '*' : '>') : ' ';
  switch (i) {
    case I_RUN:   snprintf(s, 21, "%c%s", m, mode == M_RUN ? "STOPP" : "Start"); break;
    case I_SPOOL: snprintf(s, 21, "%cSpule:    %s", m, spoolOn ? "AN" : "AUS"); break;
    case I_ZERO:  snprintf(s, 21, "%cGuide Null %s", m, guideZeroed ? "ok" : "setzen!"); break;
    case I_ZMAX:  snprintf(s, 21, "%cZug max:  %d", m, (int)P[ZUG_MAX]); break;
    case I_ZDIR:  snprintf(s, 21, "%cZug Ri.:  %s", m, P[ZUG_DIR] > 0.5 ? "CW" : "CCW"); break;
    case I_SMAX:  snprintf(s, 21, "%cSpule max:%d", m, (int)P[SPL_MAX]); break;
    case I_SDIR:  snprintf(s, 21, "%cSpule Ri.:%s", m, P[SPL_DIR] > 0.5 ? "CW" : "CCW"); break;
  }
}
void drawLcd() {
  char s[32], d[10];
  if (diaBad) strcpy(d, "--.---"); else dtostrf(dia, 6, 3, d);
  const char *mn = mode == M_RUN ? "LAEUFT" : mode == M_MANUAL ? "EINZEL" : "STOPP ";
  if (dancerBad) snprintf(s, 21, "%s%smm  ---", mn, d);
  else snprintf(s, 21, "%s%smm %3d%c", mn, d, (int)angleF, (char)0xDF);
  if (msg && millis() - msgMs < 2500) lcdLine(0, msg); else { msg = 0; lcdLine(0, s); }
  uint8_t top = item < 1 ? 0 : item > NITEM - 2 ? NITEM - 3 : item - 1;
  for (uint8_t r = 0; r < 3; r++) { itemText(top + r, s); lcdLine(r + 1, s); }
}
void knobTurn(int8_t d) {
  if (!editing) { item = constrain((int)item + d, 0, NITEM - 1); return; }
  uint8_t p = item == I_ZMAX ? ZUG_MAX : SPL_MAX;
  cmdSet(p, constrain(P[p] + d * P[ENC_INC], 200, PAR[p].hi)); lcdDirty = true;
}
void knobPress() {
  const char *e = 0;
  if (editing) { editing = false; return; }
  switch (item) {
    case I_RUN:   if (mode == M_STOP) e = cmdRun(false); else softStop(); break;
    case I_SPOOL: e = cmdSpool(!spoolOn); break;
    case I_ZERO:  e = cmdZero(); break;
    case I_ZMAX: case I_SMAX: editing = true; break;
    case I_ZDIR:  e = cmdSet(ZUG_DIR, P[ZUG_DIR] > 0.5 ? 0 : 1); lcdDirty |= !e; break;
    case I_SDIR:  e = cmdSet(SPL_DIR, P[SPL_DIR] > 0.5 ? 0 : 1); lcdDirty |= !e; break;
  }
  if (e) { msg = e; msgMs = millis(); }
}
void pollKnob() {
  static uint8_t lastSw = HIGH; static unsigned long tEnc = 0, tSw = 0; static int last = 0, rest = 0;
  unsigned long now = millis();
  encFilt = (uint8_t)P[ENC_FILT];
  int e = encoder(), per = (int)P[ENC_STEPS], d = e - last;
  if (d) {
    last = e; tEnc = now; rest += P[ENC_DIR] > 0.5 ? -d : d;
    bool turned = false;
    while (rest >= per)  { rest -= per; knobTurn(1);  turned = true; }
    while (rest <= -per) { rest += per; knobTurn(-1); turned = true; }
    if (turned) drawLcd();
  } else if (rest && per <= 4 && now - tEnc > 500) rest = 0;     // in Ruhe auf die Raste zuruecksetzen
  uint8_t s = digitalRead(ENC_SW);
  if (s == LOW && lastSw == HIGH && now - tSw > 200) { tSw = now; knobPress(); drawLcd(); }
  lastSw = s;
}

// ---------------- Start ----------------
void setup() {
  for (uint8_t i = 0; i < NAX; i++) {
    pinMode(ax[i].stepPin, OUTPUT); digitalWrite(ax[i].stepPin, LOW);
    pinMode(ax[i].dirPin, OUTPUT);
    ax[i].port = portOutputRegister(digitalPinToPort(ax[i].stepPin));
    ax[i].mask = digitalPinToBitMask(ax[i].stepPin);
    ax[i].sgn = 1;
  }
  pinMode(ENC_CLK, INPUT_PULLUP); pinMode(ENC_CT, INPUT_PULLUP); pinMode(ENC_SW, INPUT_PULLUP);
  encPortA = portInputRegister(digitalPinToPort(ENC_CLK)); encMaskA = digitalPinToBitMask(ENC_CLK);
  encPortB = portInputRegister(digitalPinToPort(ENC_CT));  encMaskB = digitalPinToBitMask(ENC_CT);
  Serial.begin(115200);
  Wire.begin();
#ifdef WIRE_HAS_TIMEOUT
  Wire.setWireTimeout(5000, true);               // ein haengender I2C-Bus friert den Mega nicht mehr ein
#endif
  loadParams();
  loadPos();
  lcd.begin(); lcd.backlight(); lcd.clear();
  memset(have, ' ', sizeof have); memset(want, ' ', sizeof want);

  noInterrupts();
  TCCR1A = 0; TCCR1B = _BV(WGM12) | _BV(CS10);
  OCR1A = F_CPU / TICK_HZ - 1; TCNT1 = 0; TIMSK1 = _BV(OCIE1A);
  interrupts();
  sendLine("ID EXTRUDER " FW_VERSION);
}

void loop() {
  static unsigned long tCtl = 0, tDan = 0, tDia = 0, tMag = 0, tTel = 0, tLcd = 0;
  noInterrupts(); loopAge = 0; interrupts();
  pollSerial();
  pollKnob();
  unsigned long now = millis();
  if (now - tCtl >= 10)  { float dt = min((now - tCtl) / 1000.0, 0.05); tCtl = now; control(dt); trackPos(); }
  if (now - tDan >= 20)  { float dt = min((now - tDan) / 1000.0, 0.5); tDan = now; readDancer(dt); poti += 0.2 * (analogRead(POTI_PIN) / 1023.0 - poti); }
  if (now - tDia >= 200) { tDia = now; readDiameter(); }
  if (now - tMag >= 1000){ tMag = now; readMagnet(); }
  if (now - tTel >= 100) { tTel = now; telemetry(); }
  if (now - tLcd >= 300) { tLcd = now; drawLcd(); if (lcdDirty && !editing && mode == M_STOP && standing()) saveParams(); }
  lcdPump();
}
