# Connecting a Real Meter

> **Electrical Safety & Prototype Disclosure**
> - The Wi-Fi path below is tested with simulated hardware only, not yet with a physical meter.
> - **Do not** attempt to connect DIY sensors to residential 230 V AC mains without qualified electrical personnel, appropriately rated current transformers (CTs), galvanic isolation, over-current protection/fusing, and regulatory-compliant enclosures.
> - Actual utility billing meters remain under TGSPDCL jurisdiction; any sub-metering hardware is strictly informational.

---

## Standardized Telemetry Data Interface (`src/types/meter.ts`)

```ts
export interface MeterReadingPacket {
  deviceId: string;       // Unique hardware node identifier (e.g., "ESP32-HYD-LT1-001")
  timestamp: string;      // ISO-8601 timestamp (UTC or +05:30 IST)
  voltage: number;        // RMS Line Voltage in Volts (0..500 V)
  current: number;        // RMS Line Current in Amps (0..200 A)
  activePowerW: number;   // Real Active Power in Watts (0..50,000 W)
  powerFactor: number;    // Power Factor (0.00..1.00)
  cumulativeKwh: number;  // Non-volatile meter cumulative energy register (kWh)
  protocol?: 'rest' | 'mqtt' | 'esp32-ws';
}
```

Validation logic resides in `src/engines/iotAdapter.ts` (`validateMeterReadingPacket`).

---

## Hardware Architecture Options

1. **ESP32 + Certified Sub-Metering Front-End**
   - **Recommended sensing approach:** Isolated energy-metering IC / module such as PZEM-004T v3.0 (opto-isolated UART with split-core CT), ADE7953 / ADE7758, or certified DIN-rail RS-485 Modbus smart meter (e.g., SDM120/SDM230) connected via isolated RS-485 transceiver to ESP32.
   - **Sample cadence:** 1 Hz telemetry packets published over TLS (`MQTTS` on port `8883` or `HTTPS POST`).

2. **What is built: HTTPS**
   - The ESP32 sends one reading every 30 seconds to `POST /api/readings`, with its device key as `Authorization: Bearer <key>`.
   - The website checks the reading, the meter's clock and the key, and refuses a total that went down. Units always come from differences in `cumulativeKwh`, so nothing is lost when Wi-Fi drops.
   - `GET /api/readings?meter=...` needs the separate view key and feeds the "Real meter" page. The public bill lookup never shows live power or daily use.
   - If no reading arrives for 3 minutes the page says "Offline" and hides the power. It never fills gaps with guessed values.

## Connecting a Meter

1. Create the Neon database from the Vercel project's Storage tab, so that `DATABASE_URL` is set. Run `db/schema.sql` in its SQL editor, then redeploy the site.
2. On your computer, run `npm run register-meter -- PWR-HYD-1001 "Owner name" "Area" 2 1` (number, name, area, sanctioned load in kW, billing day). Paste the SQL it prints into the same editor. Keep the two keys private.
3. In `firmware/esp32_smart_meter/`, copy `secrets.example.h` to `secrets.h` and fill in the Wi-Fi name, password and device key. `secrets.h` is never committed.
4. Check that `DEVICE_ID` and `BILLING_CYCLE_START_DAY` in the sketch match step 2, then upload it. The bottom line of the display says whether the website accepted the reading.
5. Open the "Real meter" page on the website and enter the meter number and view key.

**Free plan limit:** Neon's free plan allows 100 CU-hours a month, about 400 hours of the smallest size, and the database only sleeps after 5 quiet minutes. Sending every 30 seconds is right for tests and a demo. For a meter that stays on all month, set `UPLOAD_INTERVAL_MS` to `600000` (10 minutes). The page then shows "Offline" between readings, but the units and bill stay correct.
