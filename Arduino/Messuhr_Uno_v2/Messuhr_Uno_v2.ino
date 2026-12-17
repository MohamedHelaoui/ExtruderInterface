/* ============================================================================
   MESSUHR UNO  v2   (Mitutoyo Digimatic -> I2C-Slave 0x08)
   Neu gegenueber "Sender.ino":
   - Antwortet die Messuhr nicht, haengt der Uno nicht mehr fest, sondern
     meldet "ERR". Vorher blieb der letzte Wert fuer immer stehen.
   - Der Wert wird vor dem Senden fertig kopiert (kein halber Text mehr).
   Die Nachricht bleibt "+1.750mm", passt also auch zur alten Mega-Firmware.

   >>> VOR DEM HOCHLADEN: PINS PRUEFEN! <<<
   Sender.ino und Schaltplan widersprechen sich. Schau, wo die Kabel stecken:
                      Schaltplan   Sender.ino
     REQ Ausgang          2            6
     REQ Ruecklesen       3            7
     DATA                 4            3
     CLOCK (Verstaerker)  5            4
   ========================================================================== */
#include <Wire.h>

#define PINS_WIE_SCHALTPLAN 1      // 1 = Schaltplan, 0 = Sender.ino

#if PINS_WIE_SCHALTPLAN
const uint8_t PIN_REQ = 2, PIN_REQ_READ = 3, PIN_DAT = 4, PIN_CLK = 5;
#else
const uint8_t PIN_REQ = 6, PIN_REQ_READ = 7, PIN_DAT = 3, PIN_CLK = 4;
#endif

const unsigned long READ_INTERVAL = 200, EDGE_TIMEOUT = 200;   // ms
volatile char msg[9] = "ERR     ";                              // immer genau 8 Zeichen

void publish(const char *s) {
  noInterrupts();
  uint8_t i = 0; for (; s[i] && i < 8; i++) msg[i] = s[i];
  for (; i < 8; i++) msg[i] = ' ';
  interrupts();
}
void onRequest() { Wire.write((const uint8_t *)msg, 8); }

bool waitClk(uint8_t level) {
  unsigned long t = millis();
  while (digitalRead(PIN_CLK) != level) if (millis() - t > EDGE_TIMEOUT) return false;
  return true;
}

bool readGauge(uint8_t *nib) {                                  // 13 Ziffern zu 4 Bit, LSB zuerst
  digitalWrite(PIN_REQ, LOW);
  bool ok = true;
  for (uint8_t i = 0; ok && i < 52; i++) {
    if (i % 4 == 0) nib[i / 4] = 0;
    ok = waitClk(LOW);
    if (!ok) break;
    uint8_t bitv = digitalRead(PIN_DAT);
    unsigned long t = millis();
    while (digitalRead(PIN_CLK) == LOW) {                       // letzter Wert vor der steigenden Flanke zaehlt
      bitv = digitalRead(PIN_DAT);
      if (millis() - t > EDGE_TIMEOUT) { ok = false; break; }
    }
    nib[i / 4] |= bitv << (i % 4);
    if (ok && i < 51) ok = waitClk(HIGH);
  }
  digitalWrite(PIN_REQ, HIGH);
  return ok;
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_REQ, OUTPUT); digitalWrite(PIN_REQ, HIGH);
  pinMode(PIN_REQ_READ, INPUT_PULLUP);
  pinMode(PIN_CLK, INPUT); pinMode(PIN_DAT, INPUT);
  Wire.begin(0x08);
  Wire.onRequest(onRequest);
}

void loop() {
  static unsigned long last = 0;
  if (millis() - last < READ_INTERVAL) return;
  last = millis();

  uint8_t d[13];
  bool ok = readGauge(d);
  for (uint8_t i = 0; ok && i < 4; i++) ok = d[i] == 0xF;        // Kopf ist immer FFFF
  for (uint8_t i = 5; ok && i < 11; i++) ok = d[i] <= 9;
  ok = ok && (d[4] == 0 || d[4] == 8) && d[11] <= 5 && d[12] == 0;  // Vorzeichen, Komma, mm
  if (!ok) { publish("ERR"); Serial.println(F("ERR")); return; }

  long v = 0; for (uint8_t i = 5; i < 11; i++) v = v * 10 + d[i];
  float mm = v; for (uint8_t i = 0; i < d[11]; i++) mm /= 10;
  char num[12], s[16];
  dtostrf(mm, 1, 3, num);
  snprintf(s, sizeof s, "%c%smm", d[4] ? '-' : '+', num);
  publish(s); Serial.println(s);
}
