/**
 * Smart Electricity Meter & Real-Time Billing Display — ESP32 Firmware
 * Target Utility: India, Telangana, Hyderabad — TGSPDCL (LT-I: Domestic, FY 2026-27)
 *
 * Features:
 *  1. Reads live Voltage (V), Current (A), Active Power (W), Power Factor, and Energy (kWh)
 *     from PZEM-004T v3.0 over UART2 (via 3.3V<->5V logic level converter).
 *  2. Also supports non-invasive Optical IMP LED pulse counting (GPIO 27, 3200 imp/kWh)
 *     for reading any sealed household utility meter without opening it.
 *  3. Maintains IST (UTC+05:30) clock via DS3231 RTC (+ optional Wi-Fi NTP sync),
 *     automatically resetting Today's kWh at 00:00 IST while preserving Cycle & Lifetime kWh
 *     in ESP32 non-volatile flash (Preferences/NVS).
 *  4. Computes exact TGSPDCL FY 2026-27 LT-I Domestic billing including non-telescopic
 *     tier re-pricing at >100 and >200 units, fixed charges, customer charges, & duty.
 *  5. Sends each reading to the website over Wi-Fi when secrets.h exists (see
 *     secrets.example.h). Without it the meter works offline.
 *  6. Drives BOTH a 2.8" ILI9341 SPI Color TFT Display (or 20x4 I2C LCD) as the external
 *     Cost Display wired next to the meter.
 *
 * Required Arduino Libraries (install via Arduino IDE Library Manager):
 *  - PZEM004Tv30 (by Jakub Mandula)
 *  - RTClib (by Adafruit)
 *  - Adafruit GFX Library & Adafruit ILI9341 (for 2.8" TFT)
 *  - LiquidCrystal I2C (by Frank de Brabander, if using 20x4 backup LCD)
 */

#include <Arduino.h>
#include <Wire.h>
#include <SPI.h>
#include <Preferences.h>
#include <PZEM004Tv30.h>
#include <RTClib.h>
#include <Adafruit_GFX.h>
#include <Adafruit_ILI9341.h>

#if __has_include("secrets.h")
  #include "secrets.h"
  #include <WiFi.h>
  #include <esp_http_client.h>
  #include <esp_crt_bundle.h>
  #define USE_WIFI 1
#endif

// ======================== CONFIGURATION ========================
// Select display type: keep TFT enabled for 2.8" color ILI9341; uncomment LCD if using 20x4 I2C
#define USE_ILI9341_TFT 1
// #define USE_I2C_LCD_20X4 1

#ifdef USE_I2C_LCD_20X4
  #include <LiquidCrystal_I2C.h>
  LiquidCrystal_I2C lcd(0x27, 20, 4); // Use 0x3F if 0x27 shows blank
#endif

// Hardware Pin Mapping (ESP32 38-Pin DevKit)
#define PZEM_RX_PIN      16   // Connect via 5V->3.3V Logic Level Converter to PZEM TX
#define PZEM_TX_PIN      17   // Connect via 3.3V->5V Logic Level Converter to PZEM RX
#define OPTICAL_IMP_PIN  27   // LM393 Optical Pulse Sensor DO pin (powered at 3.3V!)
#define VIVA_DEMO_BTN    13   // Tactile pushbutton (to GND) toggles 1x Real vs Viva Demo Scale
#define CYCLE_RESET_BTN  14   // Hold 3 sec (to GND) resets today & cycle (or only the demo counters in demo mode)

// ILI9341 SPI TFT Pins (Hardware VSPI on ESP32)
#define TFT_CS    5
#define TFT_DC    2
#define TFT_RST   4
// Note: MOSI = GPIO 23, SCK = GPIO 18, MISO = GPIO 19, LED/BL = 3.3V

// Meter & Connection Settings
const char* const DEVICE_ID = "PWR-HYD-1001"; // Must match this meter's Unique Device ID on the website
const int BILLING_CYCLE_START_DAY = 1;       // Day of month (1-28) your billing cycle starts
const float SANCTIONED_LOAD_KW = 2.0f;       // Household sanctioned load (kW)
const float ELECTRICITY_DUTY_PER_UNIT = 0.06f; // Rs 0.06/kWh (Telangana Electricity Duty Act)
const uint16_t METER_IMP_PER_KWH = 3200;     // Standard Indian 1-phase static meter constant

// Sensor Mode:
// false = PZEM-004T v3.0 Split-Core CT (recommended primary for benchtop + consumer MCB)
// true  = Optical LM393 Pulse Sensor over sealed meter's 3200 imp/kWh LED
const bool USE_OPTICAL_PRIMARY = false;

// Website upload. The free Neon database allows about 400 hours of use a month, and it only
// sleeps after 5 quiet minutes. For a meter that stays on all month, use 600000 (10 minutes).
const char* const UPLOAD_URL = "https://power-display.vercel.app/api/readings";
const uint32_t UPLOAD_INTERVAL_MS = 30000;
const uint32_t UPLOAD_RETRY_MS = 5000;       // Wait before trying again when the website gave no answer

const uint32_t RESET_HOLD_MS = 3000;         // How long the reset button must be held
const uint32_t DEMO_DEBOUNCE_MS = 350;       // Ignore demo button bounce for this long
const uint8_t MAX_FAILED_READS = 3;          // Failed PZEM reads in a row before showing "no data"
const uint32_t OPTICAL_TIMEOUT_US = 300000000UL; // No pulse for 5 min (< ~4 W at 3200 imp/kWh) = 0 W

// ======================== GLOBAL OBJECTS ========================
HardwareSerial pzemSerial(2);
PZEM004Tv30 pzem(pzemSerial, PZEM_RX_PIN, PZEM_TX_PIN);
RTC_DS3231 rtc;
Adafruit_ILI9341 tft = Adafruit_ILI9341(TFT_CS, TFT_DC, TFT_RST);
Preferences prefs;

// ======================== STATE VARIABLES ========================
volatile uint32_t opticalPulseCount = 0;
volatile uint32_t lastPulseMicros = 0;
volatile uint32_t pulsePeriodMicros = 0;

double lifetimeKwh = 0.0;
double cycleKwh = 0.0;
double todayKwh = 0.0;
double lastRawPzemKwh = -1.0;
uint32_t lastProcessedPulses = 0;

int32_t lastSavedDate = -1;  // Last IST date seen, as YYYYMMDD
int32_t lastSavedCycle = -1; // Billing cycle that date belongs to (see billingCycleId)
bool rtcReady = false;

// Viva demo: 1 measured Wh = 1 simulated kWh. These counters start at zero each time the
// demo is switched on and are never saved, so the real totals above stay correct.
bool vivaDemoScale = false;
double demoTodayKwh = 0.0;
double demoCycleKwh = 0.0;

float measVoltage = 0.0f;
float measCurrent = 0.0f;
float measPowerW  = 0.0f;
float measPF      = 0.0f;
uint8_t failedReads = 0;
bool sensorOnline = false;

uint32_t lastDisplayMs = 0;
uint32_t lastSaveMs = 0;
uint32_t demoBtnMs = 0;
bool demoBtnWasDown = false;
uint32_t resetBtnDownMs = 0;
bool resetBtnWasDown = false;
bool resetDone = false;

// ======================== TARIFF STRUCT & LOGIC ========================
struct BillResult {
  const char* tierId;
  double energyCharges;
  double fixedCharges;
  double customerCharges;
  double dutyCharges;
  double totalPayable;
  double marginalRate;
};

/**
 * Exact TGSPDCL FY 2026-27 LT-I Domestic Billing Engine (non-telescopic tier re-pricing).
 * Verified against TGERC Retail Supply Tariff Schedule FY 2026-27 (effective 01.04.2026).
 */
BillResult calculateTgspdclLt1Bill(double units) {
  BillResult res;
  double u = units < 0.0 ? 0.0 : units;

  if (u <= 100.0) {
    res.tierId = "LT-I(A) <=100u";
    double s1 = min(u, 50.0);
    double s2 = max(0.0, u - 50.0);
    res.energyCharges = s1 * 1.95 + s2 * 3.10;
    res.fixedCharges = 10.0 * SANCTIONED_LOAD_KW;
    res.marginalRate = (u <= 50.0 ? 1.95 : 3.10) + ELECTRICITY_DUTY_PER_UNIT;
  } else if (u <= 200.0) {
    // Re-prices ALL units 0-100 to Rs 3.40/u!
    res.tierId = "LT-I(B)(i) 101-200u";
    double s1 = min(u, 100.0);
    double s2 = max(0.0, u - 100.0);
    res.energyCharges = s1 * 3.40 + s2 * 4.80;
    res.fixedCharges = 10.0 * SANCTIONED_LOAD_KW;
    res.marginalRate = 4.80 + ELECTRICITY_DUTY_PER_UNIT;
  } else {
    // Re-prices ALL units 0-200 to Rs 5.10/u!
    res.tierId = "LT-I(B)(ii) >200u";
    double s1 = min(u, 200.0);
    double s2 = min(max(0.0, u - 200.0), 100.0);
    double s3 = min(max(0.0, u - 300.0), 100.0);
    double s4 = min(max(0.0, u - 400.0), 400.0);
    double s5 = max(0.0, u - 800.0);
    res.energyCharges = s1 * 5.10 + s2 * 7.70 + s3 * 9.00 + s4 * 9.50 + s5 * 10.00;
    res.fixedCharges = (u > 800.0 ? 50.0 : 10.0) * SANCTIONED_LOAD_KW;

    if (u <= 300.0)      res.marginalRate = 7.70 + ELECTRICITY_DUTY_PER_UNIT;
    else if (u <= 400.0) res.marginalRate = 9.00 + ELECTRICITY_DUTY_PER_UNIT;
    else if (u <= 800.0) res.marginalRate = 9.50 + ELECTRICITY_DUTY_PER_UNIT;
    else                 res.marginalRate = 10.00 + ELECTRICITY_DUTY_PER_UNIT;
  }

  // Banded monthly Customer Charges (TGERC Page 294 Section 7)
  if (u <= 50.0)       res.customerCharges = 40.0;
  else if (u <= 100.0) res.customerCharges = 70.0;
  else if (u <= 200.0) res.customerCharges = 90.0;
  else if (u <= 300.0) res.customerCharges = 100.0;
  else if (u <= 400.0) res.customerCharges = 120.0;
  else if (u <= 800.0) res.customerCharges = 140.0;
  else                 res.customerCharges = 160.0;

  res.dutyCharges = u * ELECTRICITY_DUTY_PER_UNIT;
  res.totalPayable = res.energyCharges + res.fixedCharges + res.customerCharges + res.dutyCharges;
  return res;
}

// ======================== INTERRUPT HANDLER (OPTICAL LED) ========================
void IRAM_ATTR onOpticalPulseISR() {
  uint32_t nowUs = micros();
  // 40 ms debounce (max ~25 pulses/sec = ~28 kW at 3200 imp/kWh)
  if (nowUs - lastPulseMicros > 40000) {
    if (lastPulseMicros > 0) {
      pulsePeriodMicros = nowUs - lastPulseMicros;
    }
    lastPulseMicros = nowUs;
    opticalPulseCount++;
  }
}

// ======================== PERSISTENCE (NVS FLASH) ========================
void saveCountersToFlash() {
  prefs.begin("smart_meter", false);
  prefs.putDouble("lifeKwh", lifetimeKwh);
  prefs.putDouble("cycleKwh", cycleKwh);
  prefs.putDouble("todayKwh", todayKwh);
  prefs.putDouble("lastPzem", lastRawPzemKwh);
  prefs.putInt("lastDate", lastSavedDate);
  prefs.putInt("lastCycle", lastSavedCycle);
  prefs.end();
}

void loadCountersFromFlash() {
  prefs.begin("smart_meter", true);
  lifetimeKwh    = prefs.getDouble("lifeKwh", 0.0);
  cycleKwh       = prefs.getDouble("cycleKwh", 0.0);
  todayKwh       = prefs.getDouble("todayKwh", 0.0);
  lastRawPzemKwh = prefs.getDouble("lastPzem", -1.0);
  lastSavedDate  = prefs.getInt("lastDate", -1);
  lastSavedCycle = prefs.getInt("lastCycle", -1);
  prefs.end();
}

// ======================== CLOCK & BILLING CYCLE ========================
int32_t dateNumber(const DateTime& d) {
  return (int32_t)d.year() * 10000 + d.month() * 100 + d.day();
}

// Counts billing cycles, so it goes up by one on each BILLING_CYCLE_START_DAY.
int32_t billingCycleId(const DateTime& d) {
  int32_t id = (int32_t)d.year() * 12 + d.month();
  return d.day() < BILLING_CYCLE_START_DAY ? id - 1 : id;
}

void rollOverCounters(const DateTime& nowIst) {
  int32_t today = dateNumber(nowIst);
  int32_t cycle = billingCycleId(nowIst);
  if (lastSavedDate != -1) {
    // Same day, or the clock went backwards (e.g. RTC battery replaced): keep the units.
    if (today <= lastSavedDate) return;
    todayKwh = 0.0;
    if (cycle != lastSavedCycle) cycleKwh = 0.0;
  }
  lastSavedDate = today;
  lastSavedCycle = cycle;
  saveCountersToFlash();
}

// ======================== BUTTONS ========================
void handleButtons(uint32_t nowMs) {
  // Demo button: one press switches the viva demo on or off
  bool demoDown = digitalRead(VIVA_DEMO_BTN) == LOW;
  if (demoDown && !demoBtnWasDown && nowMs - demoBtnMs > DEMO_DEBOUNCE_MS) {
    demoBtnMs = nowMs;
    vivaDemoScale = !vivaDemoScale;
    demoTodayKwh = 0.0;
    demoCycleKwh = 0.0;
    Serial.printf("Viva Demo Scale mode: %s\n", vivaDemoScale ? "ON (1Wh=1kWh)" : "OFF (1x Real)");
  }
  demoBtnWasDown = demoDown;

  // Reset button: acts once, only after being held for RESET_HOLD_MS
  bool resetDown = digitalRead(CYCLE_RESET_BTN) == LOW;
  if (!resetDown) {
    resetDone = false;
  } else if (!resetBtnWasDown) {
    resetBtnDownMs = nowMs;
  } else if (!resetDone && nowMs - resetBtnDownMs >= RESET_HOLD_MS) {
    resetDone = true;
    if (vivaDemoScale) {
      demoTodayKwh = 0.0;
      demoCycleKwh = 0.0;
      Serial.println("Demo counters reset.");
    } else {
      todayKwh = 0.0;
      cycleKwh = 0.0;
      saveCountersToFlash();
      Serial.println("Today & Cycle counters reset.");
    }
  }
  resetBtnWasDown = resetDown;
}

// ======================== WI-FI & WEBSITE UPLOAD ========================
#ifdef USE_WIFI
const size_t PACKET_SIZE = 400;
QueueHandle_t uploadQueue;             // Holds only the newest reading
volatile int lastUploadStatus = 0;     // HTTP status; 0 = nothing sent yet, -1 = no answer
volatile uint32_t lastUploadOkMs = 0;

// Sending can take seconds, so it runs in its own task and never freezes the display or buttons.
void uploadTask(void*) {
  static char packet[PACKET_SIZE];
  for (;;) {
    xQueueReceive(uploadQueue, packet, portMAX_DELAY);

    esp_http_client_config_t config = {};
    config.url = UPLOAD_URL;
    config.method = HTTP_METHOD_POST;
    config.timeout_ms = 10000;
    config.crt_bundle_attach = esp_crt_bundle_attach; // Checks that it is really our website
    esp_http_client_handle_t client = esp_http_client_init(&config);
    esp_http_client_set_header(client, "Content-Type", "application/json");
    esp_http_client_set_header(client, "Authorization", "Bearer " DEVICE_KEY);
    esp_http_client_set_post_field(client, packet, strlen(packet));
    bool answered = esp_http_client_perform(client) == ESP_OK;
    int status = answered ? esp_http_client_get_status_code(client) : -1;
    esp_http_client_cleanup(client);

    if (status == 200) lastUploadOkMs = millis();
    lastUploadStatus = status;
  }
}

void startWifi() {
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  configTime(0, 0, "pool.ntp.org", "time.google.com"); // UTC
  uploadQueue = xQueueCreate(1, PACKET_SIZE);
  xTaskCreatePinnedToCore(uploadTask, "upload", 10240, nullptr, 1, nullptr, 0);
}

// Keeps the DS3231 right, so midnight and the billing day happen at the correct moment.
void syncClockFromInternet(uint32_t nowMs) {
  static uint32_t lastSyncMs = 0;
  const uint32_t IST_OFFSET_S = 19800;
  if (!rtcReady || (lastSyncMs != 0 && nowMs - lastSyncMs < 3600000UL)) return;
  time_t utc = time(nullptr);
  if (utc < 1700000000) return; // Internet time has not arrived yet
  lastSyncMs = nowMs;
  rtc.adjust(DateTime((uint32_t)(utc + IST_OFFSET_S)));
}

void queueUpload(const char* packet, uint32_t nowMs) {
  static uint32_t lastQueuedMs = 0;
  if (WiFi.status() != WL_CONNECTED) return;
  uint32_t waitMs = lastUploadStatus > 0 ? UPLOAD_INTERVAL_MS : UPLOAD_RETRY_MS;
  if (lastQueuedMs != 0 && nowMs - lastQueuedMs < waitMs) return;
  lastQueuedMs = nowMs;
  // Save first: after a power cut the total must never be lower than what the website has.
  saveCountersToFlash();
  lastSaveMs = nowMs;
  static char copy[PACKET_SIZE];
  strlcpy(copy, packet, sizeof(copy));
  xQueueOverwrite(uploadQueue, copy);
}
#endif

// One short line for the bottom of the display
void describeUpload(char* text, size_t size, uint32_t nowMs) {
#ifdef USE_WIFI
  int status = lastUploadStatus;
  if (WiFi.status() != WL_CONNECTED) snprintf(text, size, "Website: no Wi-Fi");
  else if (status == 0)   snprintf(text, size, "Website: connecting");
  else if (status == 200) snprintf(text, size, "Website: sent %lu s ago", (unsigned long)((nowMs - lastUploadOkMs) / 1000));
  else if (status == 400) snprintf(text, size, "Website: check the meter clock");
  else if (status == 401) snprintf(text, size, "Website: device ID or key is wrong");
  else if (status == 409) snprintf(text, size, "Website: total is lower than before");
  else if (status == 503) snprintf(text, size, "Website: database not ready");
  else                    snprintf(text, size, "Website: not reachable (%d)", status);
#else
  snprintf(text, size, "Website: offline mode");
#endif
}

// ======================== DISPLAY RENDERING ========================
void drawStaticTftFrame() {
#ifdef USE_ILI9341_TFT
  tft.fillScreen(0x0861); // Deep slate-navy background
  tft.fillRect(0, 0, 320, 34, 0x03E8); // Emerald header bar
  tft.setTextColor(ILI9341_WHITE);
  tft.setTextSize(2);
  tft.setCursor(10, 9);
  tft.print("TGSPDCL LIVE COST DISPLAY");

  // Dividers
  tft.drawFastHLine(8, 128, 304, 0x3186);
  tft.drawFastHLine(8, 200, 304, 0x3186);
#endif
}

void updateDisplay(const BillResult& bill, const BillResult& priorDayBill,
                   double shownTodayKwh, double shownCycleKwh, const DateTime* nowIst) {
  double todayCost = (shownTodayKwh <= 0.0)
      ? 0.0
      : (bill.energyCharges + bill.dutyCharges) - (priorDayBill.energyCharges + priorDayBill.dutyCharges);
  if (todayCost < 0.0) todayCost = shownTodayKwh * bill.marginalRate;

#ifdef USE_ILI9341_TFT
  // Clear dynamic regions cleanly
  tft.fillRect(8, 42, 304, 82, 0x0861);
  tft.fillRect(8, 134, 304, 62, 0x0861);
  tft.fillRect(8, 206, 304, 30, 0x0861);

  // Region 1: Total Cycle Payable & Today's Energy Cost
  tft.setTextSize(1);
  tft.setTextColor(0x9E73);
  tft.setCursor(12, 44);
  tft.print(vivaDemoScale ? "EST. CYCLE BILL (VIVA DEMO 1Wh=1kWh)" : "EST. MONTHLY BILL (TGSPDCL LT-I)");

  tft.setTextSize(3);
  tft.setTextColor(0x57EA); // Bright emerald
  tft.setCursor(12, 58);
  tft.printf("Rs %.2f", bill.totalPayable);

  tft.setTextSize(2);
  tft.setTextColor(ILI9341_WHITE);
  tft.setCursor(12, 92);
  tft.printf("Today: Rs %.2f", todayCost);

  tft.setTextSize(1);
  tft.setTextColor(0xFD20); // Amber
  tft.setCursor(200, 97);
  tft.printf("Rate: Rs %.2f/u", bill.marginalRate);

  // Region 2: Meter Telemetry (Units & Power)
  tft.setTextSize(2);
  tft.setTextColor(0x87FF);
  tft.setCursor(12, 138);
  tft.printf("Units: %.3f kWh", shownCycleKwh);

  tft.setTextSize(1);
  tft.setTextColor(ILI9341_WHITE);
  tft.setCursor(12, 165);
  tft.printf("Today: %.3f u  |  Life: %.3f u", shownTodayKwh, lifetimeKwh);

  tft.setCursor(12, 182);
  if (sensorOnline) {
    tft.printf("Load: %.1f W  |  %.1f V  |  %.2f A  PF %.2f",
               measPowerW, measVoltage, measCurrent, measPF);
  } else {
    tft.setTextColor(0xFD20); // Amber
    tft.print("NO METER DATA - check sensor & mains");
  }

  // Region 3: Tier & Clock Status
  tft.setTextSize(1);
  tft.setTextColor(0xA7F4);
  tft.setCursor(12, 212);
  tft.print(bill.tierId);
  if (nowIst) {
    tft.setCursor(185, 212);
    tft.printf("%02d/%02d %02d:%02d:%02d IST",
               nowIst->day(), nowIst->month(),
               nowIst->hour(), nowIst->minute(), nowIst->second());
  }
  char upload[48];
  describeUpload(upload, sizeof(upload), millis());
  tft.setCursor(12, 225);
  tft.print(upload);
#endif

#ifdef USE_I2C_LCD_20X4
  lcd.setCursor(0, 0);
  if (sensorOnline) lcd.printf("U:%.3fkWh %4.0fW     ", shownCycleKwh, measPowerW);
  else              lcd.printf("%-20s", "NO METER DATA");
  lcd.setCursor(0, 1);
  lcd.printf("Today: Rs%7.2f    ", todayCost);
  lcd.setCursor(0, 2);
  lcd.printf("Cycle: Rs%7.2f    ", bill.totalPayable);
  lcd.setCursor(0, 3);
  lcd.printf("%-20s", bill.tierId);
#endif
}

// ======================== SETUP & MAIN LOOP ========================
void setup() {
  Serial.begin(115200);
  Wire.begin(21, 22);

  pinMode(OPTICAL_IMP_PIN, INPUT);
  pinMode(VIVA_DEMO_BTN, INPUT_PULLUP);
  pinMode(CYCLE_RESET_BTN, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(OPTICAL_IMP_PIN), onOpticalPulseISR, RISING);

  loadCountersFromFlash();

  rtcReady = rtc.begin();
  if (rtcReady && rtc.lostPower()) {
    // Set to compile time if RTC battery was just inserted; sync accurately via NTP when online
    rtc.adjust(DateTime(F(__DATE__), F(__TIME__)));
  }

#ifdef USE_ILI9341_TFT
  tft.begin();
  tft.setRotation(1); // Landscape 320x240
  drawStaticTftFrame();
#endif

#ifdef USE_I2C_LCD_20X4
  lcd.init();
  lcd.backlight();
  lcd.clear();
#endif

#ifdef USE_WIFI
  startWifi();
#endif

  Serial.println("TGSPDCL Smart Meter Cost Display Booted.");
}

void loop() {
  uint32_t nowMs = millis();

  handleButtons(nowMs);

  // Update every 1,000 ms
  if (nowMs - lastDisplayMs >= 1000) {
    lastDisplayMs = nowMs;

    // 1. Check Midnight IST / Billing Cycle Rollover via DS3231 RTC
    DateTime nowIst;
    bool clockOk = false;
#ifdef USE_WIFI
    syncClockFromInternet(nowMs);
#endif
    if (rtcReady) {
      nowIst = rtc.now();
      clockOk = nowIst.isValid();
      if (clockOk) rollOverCounters(nowIst);
    }

    // 2. Read Energy Delta from PZEM-004T or Optical IMP LED
    double deltaKwh = 0.0;
    bool freshReading = false; // True only if the sensor answered in this pass

    if (!USE_OPTICAL_PRIMARY) {
      float v = pzem.voltage();
      float c = pzem.current();
      float p = pzem.power();
      float e = pzem.energy();
      float pf = pzem.pf();

      freshReading = !isnan(v) && !isnan(c) && !isnan(p) && !isnan(e) && !isnan(pf);
      if (freshReading) {
        measVoltage = v;
        measCurrent = c;
        measPowerW  = p;
        measPF      = pf;
        failedReads = 0;
        sensorOnline = true;
      } else if (failedReads < MAX_FAILED_READS && ++failedReads == MAX_FAILED_READS) {
        // Do not leave old readings on screen as if they were live
        measVoltage = measCurrent = measPowerW = measPF = 0.0f;
        sensorOnline = false;
      }

      if (!isnan(e)) {
        if (lastRawPzemKwh < 0.0) {
          lastRawPzemKwh = e;
        } else if (e >= lastRawPzemKwh) {
          deltaKwh = (double)e - lastRawPzemKwh;
          lastRawPzemKwh = e;
        } else {
          // PZEM was manually reset
          lastRawPzemKwh = e;
        }
      }
    } else {
      // Optical pulse counting (3200 impulses = 1 kWh)
      noInterrupts();
      uint32_t pulses = opticalPulseCount;
      uint32_t periodUs = pulsePeriodMicros;
      uint32_t sincePulseUs = micros() - lastPulseMicros;
      if (periodUs > 0 && sincePulseUs >= OPTICAL_TIMEOUT_US) {
        // Forget the old pulse so the next one starts a new measurement
        pulsePeriodMicros = 0;
        lastPulseMicros = 0;
        periodUs = 0;
      }
      interrupts();

      uint32_t newPulses = pulses - lastProcessedPulses;
      lastProcessedPulses = pulses;
      deltaKwh = (double)newPulses / (double)METER_IMP_PER_KWH;

      // The LED gives energy only: voltage and power factor are assumed, not measured.
      measVoltage = 230.0f;
      measPF = 1.0f;
      if (periodUs > 0) {
        // 1 kWh = 3.6e12 W*us. If the next pulse is late, the load has dropped, so let the
        // reading fall with the wait instead of holding the old value.
        uint32_t intervalUs = max(periodUs, sincePulseUs);
        measPowerW = 3.6e12f / ((float)METER_IMP_PER_KWH * (float)intervalUs);
      } else {
        measPowerW = 0.0f;
      }
      measCurrent = measPowerW / measVoltage;
      freshReading = true;
      sensorOnline = true;
    }

    if (deltaKwh > 0.0) {
      todayKwh += deltaKwh;
      cycleKwh += deltaKwh;
      lifetimeKwh += deltaKwh;
      if (vivaDemoScale) {
        demoTodayKwh += deltaKwh * 1000.0;
        demoCycleKwh += deltaKwh * 1000.0;
      }
    }

    // 3. Calculate TGSPDCL LT-I Domestic Billing for the counters on screen
    double shownTodayKwh = vivaDemoScale ? demoTodayKwh : todayKwh;
    double shownCycleKwh = vivaDemoScale ? demoCycleKwh : cycleKwh;
    BillResult bill = calculateTgspdclLt1Bill(shownCycleKwh);
    BillResult priorBill = calculateTgspdclLt1Bill(max(0.0, shownCycleKwh - shownTodayKwh));

    // 4. Refresh Physical Display
    updateDisplay(bill, priorBill, shownTodayKwh, shownCycleKwh, clockOk ? &nowIst : nullptr);

    // 5. Send the reading as JSON (MeterReadingPacket) to Serial and, with Wi-Fi, the website.
    // Always the real totals, never the demo ones. Skipped without a fresh reading or a
    // working clock, because the website must not receive guessed values.
    if (freshReading && clockOk) {
      char packet[400];
      snprintf(packet, sizeof(packet),
        "{\"deviceId\":\"%s\",\"timestamp\":\"%04d-%02d-%02dT%02d:%02d:%02d+05:30\","
        "\"voltage\":%.1f,\"current\":%.3f,\"activePowerW\":%.1f,\"powerFactor\":%.2f,"
        "\"cumulativeKwh\":%.4f,\"cycleBillInr\":%.2f}",
        DEVICE_ID, nowIst.year(), nowIst.month(), nowIst.day(),
        nowIst.hour(), nowIst.minute(), nowIst.second(),
        measVoltage, measCurrent, measPowerW, measPF, lifetimeKwh,
        calculateTgspdclLt1Bill(cycleKwh).totalPayable
      );
      Serial.println(packet);
#ifdef USE_WIFI
      queueUpload(packet, nowMs);
#endif
    } else {
      Serial.printf("No packet: %s\n", clockOk ? "no meter reading" : "clock not ready");
    }

    // 6. Save to NVS Flash every 30 seconds
    if (nowMs - lastSaveMs >= 30000) {
      lastSaveMs = nowMs;
      saveCountersToFlash();
    }
  }
}
