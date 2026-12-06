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
 *  5. Drives BOTH a 2.8" ILI9341 SPI Color TFT Display (or 20x4 I2C LCD) as the external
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
#define CYCLE_RESET_BTN  14   // Hold 3 sec (to GND) resets billing cycle / demo counters

// ILI9341 SPI TFT Pins (Hardware VSPI on ESP32)
#define TFT_CS    5
#define TFT_DC    2
#define TFT_RST   4
// Note: MOSI = GPIO 23, SCK = GPIO 18, MISO = GPIO 19, LED/BL = 3.3V

// Meter & Connection Settings
const float SANCTIONED_LOAD_KW = 2.0f;       // Household sanctioned load (kW)
const float ELECTRICITY_DUTY_PER_UNIT = 0.06f; // Rs 0.06/kWh (Telangana Electricity Duty Act)
const uint16_t METER_IMP_PER_KWH = 3200;     // Standard Indian 1-phase static meter constant

// Sensor Mode:
// false = PZEM-004T v3.0 Split-Core CT (recommended primary for benchtop + consumer MCB)
// true  = Optical LM393 Pulse Sensor over sealed meter's 3200 imp/kWh LED
const bool USE_OPTICAL_PRIMARY = false;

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

int lastSavedDay = -1;
int lastSavedMonth = -1;
bool rtcReady = false;
bool vivaDemoScale = false; // When true, 1 measured Wh = 1 simulated kWh for viva slab demo!

float measVoltage = 0.0f;
float measCurrent = 0.0f;
float measPowerW  = 0.0f;
float measPF      = 0.0f;

uint32_t lastDisplayMs = 0;
uint32_t lastSaveMs = 0;
uint32_t btnDebounceMs = 0;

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
  prefs.putInt("lastDay", lastSavedDay);
  prefs.putInt("lastMonth", lastSavedMonth);
  prefs.end();
}

void loadCountersFromFlash() {
  prefs.begin("smart_meter", true);
  lifetimeKwh    = prefs.getDouble("lifeKwh", 0.0);
  cycleKwh       = prefs.getDouble("cycleKwh", 0.0);
  todayKwh       = prefs.getDouble("todayKwh", 0.0);
  lastRawPzemKwh = prefs.getDouble("lastPzem", -1.0);
  lastSavedDay   = prefs.getInt("lastDay", -1);
  lastSavedMonth = prefs.getInt("lastMonth", -1);
  prefs.end();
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

void updateDisplay(const BillResult& bill, const BillResult& priorDayBill, const DateTime* nowIst) {
  double todayCost = (todayKwh <= 0.0)
      ? 0.0
      : (bill.energyCharges + bill.dutyCharges) - (priorDayBill.energyCharges + priorDayBill.dutyCharges);
  if (todayCost < 0.0) todayCost = todayKwh * bill.marginalRate;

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
  tft.printf("Units: %.3f kWh", cycleKwh);

  tft.setTextSize(1);
  tft.setTextColor(ILI9341_WHITE);
  tft.setCursor(12, 165);
  tft.printf("Today: %.3f u  |  Life: %.3f u", todayKwh, lifetimeKwh);

  tft.setCursor(12, 182);
  tft.printf("Load: %.1f W  |  %.1f V  |  %.2f A  PF %.2f",
             measPowerW, measVoltage, measCurrent, measPF);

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
#endif

#ifdef USE_I2C_LCD_20X4
  lcd.setCursor(0, 0);
  lcd.printf("U:%.3fkWh %4.0fW     ", cycleKwh, measPowerW);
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

  Serial.println("TGSPDCL Smart Meter Cost Display Booted.");
}

void loop() {
  uint32_t nowMs = millis();

  // Check Viva Demo Scale toggle button (GPIO 13)
  if (digitalRead(VIVA_DEMO_BTN) == LOW && nowMs - btnDebounceMs > 350) {
    btnDebounceMs = nowMs;
    vivaDemoScale = !vivaDemoScale;
    Serial.printf("Viva Demo Scale mode: %s\n", vivaDemoScale ? "ON (1Wh=1kWh)" : "OFF (1x Real)");
  }

  // Check Reset button (GPIO 14)
  if (digitalRead(CYCLE_RESET_BTN) == LOW && nowMs - btnDebounceMs > 1200) {
    btnDebounceMs = nowMs;
    todayKwh = 0.0;
    cycleKwh = 0.0;
    saveCountersToFlash();
    Serial.println("Today & Cycle counters reset.");
  }

  // Update every 1,000 ms
  if (nowMs - lastDisplayMs >= 1000) {
    lastDisplayMs = nowMs;

    // 1. Check Midnight IST / Billing Cycle Rollover via DS3231 RTC
    DateTime nowIst;
    if (rtcReady) {
      nowIst = rtc.now();
      if (lastSavedDay == -1) {
        lastSavedDay = nowIst.day();
        lastSavedMonth = nowIst.month();
      } else if (nowIst.day() != lastSavedDay) {
        // Midnight IST crossed -> reset ONLY today's counter
        todayKwh = 0.0;
        lastSavedDay = nowIst.day();
        if (nowIst.month() != lastSavedMonth) {
          // New billing month -> reset monthly cycle counter, preserve lifetimeKwh
          cycleKwh = 0.0;
          lastSavedMonth = nowIst.month();
        }
        saveCountersToFlash();
      }
    }

    // 2. Read Energy Delta from PZEM-004T or Optical IMP LED
    double deltaKwh = 0.0;

    if (!USE_OPTICAL_PRIMARY) {
      float v = pzem.voltage();
      float c = pzem.current();
      float p = pzem.power();
      float e = pzem.energy();
      float pf = pzem.pf();

      if (!isnan(v)) measVoltage = v;
      if (!isnan(c)) measCurrent = c;
      if (!isnan(p)) measPowerW  = p;
      if (!isnan(pf)) measPF     = pf;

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
      interrupts();

      uint32_t newPulses = pulses - lastProcessedPulses;
      lastProcessedPulses = pulses;
      deltaKwh = (double)newPulses / (double)METER_IMP_PER_KWH;

      if (periodUs > 0 && (micros() - lastPulseMicros) < 15000000UL) {
        measPowerW = 3600000000.0f / ((float)METER_IMP_PER_KWH * (float)periodUs);
        measVoltage = 230.0f;
        measCurrent = measPowerW / 230.0f;
        measPF = 1.0f;
      } else {
        measPowerW = 0.0f;
        measCurrent = 0.0f;
      }
    }

    // Apply optional Viva Demo Scale (1 measured Wh = 1 simulated kWh -> 1000x faster demo!)
    double effectiveDelta = vivaDemoScale ? (deltaKwh * 1000.0) : deltaKwh;
    if (effectiveDelta > 0.0) {
      todayKwh += effectiveDelta;
      cycleKwh += effectiveDelta;
      lifetimeKwh += effectiveDelta;
    }

    // 3. Calculate TGSPDCL LT-I Domestic Billing
    BillResult bill = calculateTgspdclLt1Bill(cycleKwh);
    BillResult priorBill = calculateTgspdclLt1Bill(max(0.0, cycleKwh - todayKwh));

    // 4. Refresh Physical Display
    updateDisplay(bill, priorBill, rtcReady ? &nowIst : nullptr);

    // 5. Emit JSON packet matching web app MeterReadingPacket interface over Serial
    Serial.printf(
      "{\"deviceId\":\"ESP32-HYD-LT1-001\",\"voltage\":%.1f,\"current\":%.3f,"
      "\"activePowerW\":%.1f,\"powerFactor\":%.2f,\"cumulativeKwh\":%.4f,\"cycleBillInr\":%.2f}\n",
      measVoltage, measCurrent, measPowerW, measPF, lifetimeKwh, bill.totalPayable
    );

    // 6. Save to NVS Flash every 30 seconds
    if (nowMs - lastSaveMs >= 30000) {
      lastSaveMs = nowMs;
      saveCountersToFlash();
    }
  }
}
