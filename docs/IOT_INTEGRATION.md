# Future Real-Meter & IoT Hardware Integration Architecture

> **Electrical Safety & Prototype Disclosure**
> - **No physical hardware is connected** in this prototype.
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

2. **REST Ingestion Path**
   - Endpoint (future backend): `POST /api/iot/readings` with device bearer token / mTLS.
   - Server validates `MeterReadingPacket`, computes interval delta from `cumulativeKwh` (never relying solely on tick power if packets drop), stores to time-series DB (e.g., Supabase Postgres / Timescale), and pushes updates via WebSocket/SSE.

3. **MQTT-over-WebSocket Path**
   - Topic convention: `smartmeter/tgspdcl/{deviceId}/telemetry`
   - Frontend subscribes via `wss://` broker when switched to `Actual Meter Adapter` mode.
   - **Zero-Fabrication Rule:** When `dataSourceMode === 'hardware_live'`, the virtual appliance simulation timer is halted and offline gaps are **never** fabricated from simulated appliances; missed intervals reconcile exclusively from the hardware `cumulativeKwh` register delta once live packets resume.
