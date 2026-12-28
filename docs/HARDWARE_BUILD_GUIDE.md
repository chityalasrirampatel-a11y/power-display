# BTech Final Year Electrical Project — Practical Hardware Build Guide
**Project:** Smart Electricity Meter & Real-Time INR Cost Display (TGSPDCL LT-I Domestic)  
**Firmware Included:** [`firmware/esp32_smart_meter/esp32_smart_meter.ino`](../firmware/esp32_smart_meter/esp32_smart_meter.ino)

---

## 1. Answering Your First Question: "How to Train / Teach the Display?"

You do **not** use AI or machine learning training here. An electricity meter cost display must be **100% mathematically deterministic** so it matches official utility bills:

1. **You program the ESP32** (using Arduino IDE in C++) with the exact **TGSPDCL FY 2026–27 LT-I Domestic tariff rules** (`LT-I(A)`, `LT-I(B)(i)`, `LT-I(B)(ii)` tier repricing, fixed charges `₹10/₹50 per kW`, banded customer charges `₹40–₹160`, and electricity duty `₹0.06/unit`).
2. **You persist units (`todayKwh`, `cycleKwh`, `lifetimeKwh`) in ESP32 NVS Flash (`Preferences`)** so even if the power goes out, the unit count is never lost.
3. **You attach a DS3231 RTC clock module** so at `00:00:00 IST` midnight, the ESP32 automatically resets **Today's Units** while keeping **Monthly Cycle** and **Lifetime Units**.
4. **Live Viva Demo Shortcut Included in Code:** During a 5-minute BTech viva, a 100 W bulb only consumes `0.008 kWh` (~2 paise). Pressing the **Viva Demo Button on `GPIO 13`** switches `1 measured Wh = 1 simulated kWh` so real loads on your board visibly cross `50 -> 100 -> 200` units and demonstrate TGSPDCL slab jumps live on the physical display!

---

## 2. How to Connect the Display to ANY Existing Home Power Meter (Legally & Safely)

> **CRITICAL SAFETY & LEGAL RULE (Indian Electricity Act, 2003 — Section 135):**  
> **NEVER break the tamper seal or open your utility's TGSPDCL meter.** Touching utility-side service cables is illegal and exposes lethal 230 V AC unfused mains.

There are **two completely safe, legal ways** to connect your display to a real household meter:

### Method A — Non-Invasive Optical Pulse Reader (Clips onto the Outside Glass of ANY Sealed Home Meter)
Every digital single-phase home meter in India (`L&T`, `HPL`, `Genus`, `Secure`) has a blinking red LED on the front labeled **`IMP` / `CAL` (`3200 imp/kWh` or `1600 imp/kWh`)**.
- Stick the **LM393 Photodiode / Light Sensor Module** directly over that blinking LED using black electrical tape (shielding ambient room light).
- Every **3,200 blinks = exactly 1.000 kWh** consumed on your official utility meter.
- **Zero AC wires touched!** Works on every home meter in Telangana.

### Method B — Consumer-Side Split-Core CT Clamp (Recommended for Live Watts + Voltage + Cost)
On the **consumer side AFTER your home's Main MCB** (or on your BTech demonstration board):
- Clip the **PZEM-004T v3.0 Split-Core 100A Current Transformer (CT)** around the single **Live (Phase)** wire (never clamp both Phase and Neutral together, or magnetic fields cancel to zero!).
- Connect the PZEM-004T voltage sense leads across Phase (`L`) and Neutral (`N`) protected by your MCB.
- The PZEM-004T module is **opto-isolated**, communicating safely over UART (`5V -> 3.3V` level shifted) to your ESP32, which drives the **Cost Display** mounted right next to the meter!

---

## 3. Physical Layout for Your BTech Hardware Demonstration Board

Mount everything neatly on a **2 ft × 1.5 ft laminated plywood or acrylic board** matching your website diagram from Left → Center → Right:

```
[230V AC Plug] ──> [16A SP MCB] ──> [3-4 Switches + Real Loads (LED, 100W Bulb, Socket for Iron)]
                                           │
                                    (Phase Wire through Split-Core CT + Real Digital kWh Meter)
                                           ▼
                       [CENTER: HPL / L&T Static kWh Meter + PZEM-004T]
                                           │ (4-wire Logic-Shifted UART / Data Cable)
                                           ▼
                       [RIGHT: ESP32 + 2.8" ILI9341 Color Cost Display Box]
```

- **Left Side of Board:** 16A MCB + Modular Switch Board wired to:
  1. `10 W LED Bulb` (shows low load & slow meter blink)
  2. `100 W / 200 W Incandescent Bulb` (visible resistive load)
  3. `5A / 16A Demo Socket` (plug in an Electric Iron / Kettle `1,000 W` during viva!)
- **Center of Board:** Real **Single-Phase Digital Static kWh Meter (`3200 imp/kWh`)** + **PZEM-004T Split-Core CT** clipped on its outgoing Live wire + **LM393 Optical Sensor** taped on the meter's `IMP` LED.
- **Right Side of Board:** Sleek acrylic/project box housing the **2.8" ILI9341 Color TFT Display** (or 20×4 LCD) + **ESP32 + DS3231 RTC**, connected from the meter box by a neat 4-core/ribbon signal cable!

---

## 4. Exact Pin-by-Pin Wiring Table (Low-Voltage Electronics)

> **CRITICAL:** PZEM-004T v3.0 UART runs at **5 V TTL**, while ESP32 GPIOs are **3.3 V ONLY**. Always wire `TX`/`RX` through the **4-Channel Bi-Directional Logic Level Converter**!

| Module | Module Pin | Connects To | Notes |
|---|---|---|---|
| **Power (5V 2A SMPS)** | `+5V` / `GND` | ESP32 `VIN` (or 5V) & `GND`, Logic Level `HV` | Common `GND` across ESP32, Level Shifter, PZEM, RTC |
| **ESP32 Power Out** | `3.3V` / `GND` | Logic Level `LV`, TFT `VCC`/`LED`, DS3231 `VCC`, LM393 `VCC` | Keeps sensors & TFT at safe 3.3 V |
| **PZEM-004T v3.0** | `5V` / `GND` | `5V` supply / `GND` | High-voltage side (`L`/`N` & CT coil) connects only to 230V load side |
| **PZEM-004T v3.0** | `TX` / `RX` | Logic Shifter `HV1` / `HV2` → `LV1` / `LV2` → ESP32 `GPIO 16` (RX2) / `GPIO 17` (TX2) | Cross-connected: PZEM TX → ESP32 RX (`GPIO 16`) |
| **2.8" ILI9341 TFT** | `CS / DC / RST` | ESP32 `GPIO 5` / `GPIO 2` / `GPIO 4` | SPI control pins |
| **2.8" ILI9341 TFT** | `SDI(MOSI) / SCK / SDO(MISO)` | ESP32 `GPIO 23` / `GPIO 18` / `GPIO 19` | Hardware VSPI bus |
| **DS3231 RTC** | `SDA / SCL` | ESP32 `GPIO 21` / `GPIO 22` | I2C bus (3.3 V) |
| **LM393 Optical Sensor** | `DO` | ESP32 `GPIO 27` | Powered at **3.3 V** (`VCC = 3.3V`) |
| **Viva Demo Button** | Switch pins | ESP32 `GPIO 13` & `GND` | Short press toggles `1 Wh = 1 kWh` slab demo. Demo units start at 0 and never change the real totals |
| **Cycle Reset Button** | Switch pins | ESP32 `GPIO 14` & `GND` | Hold 3 s to zero today & cycle counters (only the demo counters in demo mode) |

*(Optional if using 20×4 I2C LCD instead of TFT: Connect `SDA -> GPIO 21`, `SCL -> GPIO 22` via Level Shifter `HV/LV` if LCD backpack runs on `5V`.)*

---

## 5. Complete Verified Bill of Materials (India Store Links & Est. Budget)

### A. Online Electronics & Metering Components

| # | Component | Qty | Approx. Price (INR) | Verified Store Link(s) |
|---|---|---|---|---|
| 1 | **ESP32 38-Pin Development Board (Wi-Fi + BLE)** | 1 | ₹120 – ₹449 | [Robu.in](https://robu.in/product/esp32-38pin-development-board-wifibluetooth-ultra-low-power-consumption-dual-core/) · [ElectronicsComp](https://www.electronicscomp.com/esp32-development-board-with-wifi-bluetooth-india) |
| 2 | **Peacefair PZEM-004T v3.0 AC Meter + 100A Split-Core CT** | 1 | ~₹1,047 | [Robu.in (Split CT + Case)](https://robu.in/product/pzem-004t-with-split-ct-with-outcase-ac-meter/) · [Robu.in (Closed CT)](https://robu.in/product/pzem-004t-with-coil-ct-with-outcasehot-ac-meter/) |
| 3 | **2.8" / 2.4" SPI Color TFT Display (`ILI9341`, 240×320)** | 1 | ₹699 – ₹725 | [ElectronicsComp (2.8" ILI9341)](https://www.electronicscomp.com/2.8-inch-tft-touch-screen-display-module-with-spi-interface-240x320) · [Robu.in (2.8")](https://robu.in/product/2-8-inch-spi-touch-screen-module-tft-interface-240320/) · [Robu.in (2.4")](https://robu.in/product/2-4-inch-spi-interface-240x320-touch-screen-tft-display-module/) |
| 4 | **20×4 I2C LCD Display (`LCD2004`)** *(Backup / Secondary)* | 1 | ~₹319 | [Robu.in (I2C LCD2004)](https://robu.in/product/lcd2004-parallel-lcd-display-with-iic-i2c-interfaceyellow-backlight/) · [ElectronicsComp](https://www.electronicscomp.com/20x4-character-blue-lcd-display) |
| 5 | **LM393 Optical Light/Pulse Sensor Module** *(For sealed home meters)* | 1 | ₹35 – ₹75 | [Robu.in](https://robu.in/product/lm393-photosensitive-light-dependent-control-sensor-module/) |
| 6 | **DS3231 Precision RTC Module** *(+ CR2032 coin cell locally)* | 1 | ₹189 – ₹245 | [ElectronicsComp](https://www.electronicscomp.com/ds3231-rtc-module-india) · [Robu.in](https://robu.in/product/ds3231-rtc-module-precise-real-time-clock-i2c-at24c32-without-cell/) |
| 7 | **4-Channel Bi-Directional Logic Level Converter (3.3V ↔ 5V)** | 1 | ₹35 – ₹65 | [Robu.in](https://robu.in/product/level-converter-4-channel/) |
| 8 | **Single-Phase Digital kWh Sub-Meter (5–30A, 3200 imp/kWh)** | 1 | ₹811 – ₹1,950 | [HPL Meter (Moglix)](https://www.moglix.com/hpl-5-30a-single-phase-lcd-energy-meter-sppb1310000e1/mp/msn2qgx09te9e9) · [L&T EM101 (Moglix)](https://www.moglix.com/l-t-em101-5-30a-single-phase-kwh-meter-with-lcd-display-wm101bc5dl0box/mp/msne5n83q6n0kl) |
| 9 | **16A Single-Pole MCB (C-Curve Protection)** | 1 | ₹165 – ₹289 | [Havells 16A (Moglix)](https://www.moglix.com/havells-euro-ii-16a-single-pole-c-curve-mcb-dhmgcspf016/mp/msn2ve9ayaawcr) · [Schneider 16A (Moglix)](https://www.moglix.com/schneider-16a-single-pole-c-curve-xc60-mcb-a9n1p16c/mp/msn2ve5h3e8wkf) |
| 10 | **Breadboard + MB102 Power Supply + Jumper Wires** | 1 set | ₹180 – ₹280 | [Robu Kit](https://robu.in/product/mb102-830-points-solderless-prototype-breadboard-power-supply-module-140-jumper-wires-arduino-diy-starter-kit/) · [ElectronicsComp Jumpers](https://www.electronicscomp.com/flexible-breadboard-jumper-wires-65-pieces-pack) |
| 11 | **5V 2A Regulated SMPS Adapter** | 1 | ~₹145 | [ElectronicsComp](https://www.electronicscomp.com/power-supply?limit=15&page=18) |
| 12 | *(Optional)* **5V 4-Channel Relay Module** *(for auto/remote load cutoff)* | 1 | ₹140 – ₹220 | [Robu.in](https://robu.in/product/5v-4-channel-relay-module/) |

### B. Local Hyderabad Hardware / Electrical Shop Items (~₹600–₹900 total)
*(Buy these faster & cheaper at a local electrical shop — e.g., Troopcazar / Gujarati Galli / Koti in Hyderabad):*
- 2 ft × 1.5 ft Plywood or Acrylic Sheet + PVC Enclosure Box for Display
- 1.5 sq.mm Red (Phase) & Black (Neutral) insulated copper wire (5 meters each)
- 3-pin 16A heavy-duty mains plug top + 4-way modular gang box with switches + 16A socket
- 2× Batten Bulb Holders + 1× 9W/10W LED Bulb + 1× 100W/200W Incandescent Bulb
- 2× Tactile Pushbuttons (for Demo Scale & Reset), CR2032 cell (for DS3231), insulation tape & cable ties

**Estimated Total Hardware Cost:** **~₹3,800 – ₹5,000** (or ~₹2,900 if skipping the optional relay & backup LCD).

---

## 6. Step-by-Step Build & Coding Workflow (3-Week BTech Schedule)

1. **Week 1 — Order Parts & Bench-Test Low Voltage (No 230V Yet!):**
   - Install **Arduino IDE 2.x** + **ESP32 Board Package** (`esp32 by Espressif Systems`).
   - Install Libraries: `PZEM004Tv30`, `RTClib`, `Adafruit GFX Library`, `Adafruit ILI9341`.
   - Wire ESP32 + 2.8" TFT + DS3231 RTC on the breadboard using **USB 5V power only**.
   - Flash [`firmware/esp32_smart_meter/esp32_smart_meter.ino`](../firmware/esp32_smart_meter/esp32_smart_meter.ino) and confirm the display boots and updates IST time cleanly. With no units yet it shows the ₹60.00 monthly minimum (₹20 fixed + ₹40 customer charge) and `NO METER DATA`, because the PZEM only answers when its mains side is powered.
   - Set `DEVICE_ID` (same ID as on the website) and `BILLING_CYCLE_START_DAY` near the top of the sketch.
   - The meter works offline until you add Wi-Fi. To send readings to the website, follow [Connecting a Meter](IOT_INTEGRATION.md#connecting-a-meter).
2. **Week 2 — Wire the 230V Demo Board (Under Faculty / Lab Technician Supervision!):**
   - Mount the **16A MCB**, **HPL/L&T Digital Meter**, and **Load Switches + Bulb Holders** onto the plywood board.
   - Verify continuity & polarity (`Live -> MCB -> Meter L-IN -> Meter L-OUT -> Switches -> Loads`) with a multimeter **before** plugging in mains.
   - Clip the **PZEM-004T Split-Core CT** onto the outgoing `L-OUT` wire and connect PZEM UART through the **Logic Level Converter** to ESP32.
   - Verify that turning ON the 100 W bulb reads `~95–105 W` on both the HPL/L&T meter and your ESP32 Cost Display.
3. **Week 3 — Test Optical Sensor + Viva Polish:**
   - Also test taping the **LM393 Optical Sensor** over the HPL/L&T meter's `IMP` LED (`USE_OPTICAL_PRIMARY = true`) and verify pulse counting works non-invasively (proving compatibility with any sealed home meter!).
   - Mount the Cost Display neatly on the right side of the board with clean cable channels, label every section (`Appliances -> Energy Meter -> Real-Time Cost Display`), and test the **GPIO 13 Viva Demo Button** (`1 Wh = 1 kWh`) so you can demonstrate TGSPDCL slab transitions live during your presentation!
