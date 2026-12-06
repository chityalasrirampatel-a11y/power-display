import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Cpu, Radio } from 'lucide-react';
import type { DataSourceMode, HardwareFeedState } from '../../types/meter';
import {
  createSampleEsp32Packet,
  type MeterPacketValidationResult,
} from '../../engines/iotAdapter';

interface IotReadinessTabProps {
  hardwareFeed: HardwareFeedState;
  instantLoadW: number;
  cumulativeKwh: number;
  onSetDataSourceMode: (mode: DataSourceMode) => void;
  onIngestPacket: (raw: unknown) => MeterPacketValidationResult;
}

export function IotReadinessTab({
  hardwareFeed,
  instantLoadW,
  cumulativeKwh,
  onSetDataSourceMode,
  onIngestPacket,
}: IotReadinessTabProps) {
  const [payloadText, setPayloadText] = useState(() =>
    JSON.stringify(createSampleEsp32Packet('ESP32-HYD-LT1-001', 1675, 142.85), null, 2)
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleLoadSample = () => {
    const sample = createSampleEsp32Packet(
      hardwareFeed.deviceId,
      Math.max(235, Math.round(instantLoadW) || 1675),
      Number((cumulativeKwh || 142.85).toFixed(3))
    );
    setPayloadText(JSON.stringify(sample, null, 2));
    setFeedback(null);
  };

  const handleIngest = () => {
    try {
      const parsed = JSON.parse(payloadText) as unknown;
      const result = onIngestPacket(parsed);
      if (result.valid) {
        setFeedback(
          'Validated telemetry packet accepted into hardware preview buffer (still non-production test data).'
        );
      } else {
        setFeedback(null);
      }
    } catch (err) {
      setFeedback(
        `Invalid JSON syntax: ${err instanceof Error ? err.message : 'Unable to parse JSON'}`
      );
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Safety & Non-Hardware Disclosure */}
      <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div className="space-y-1">
            <div className="text-sm font-bold">
              Prototype Notice: No Physical Hardware Connected
            </div>
            <p className="leading-relaxed">
              This prototype does not have live mains metering hardware attached. Future real-meter
              integration supports ESP32 + certified CT/energy IC modules (e.g., PZEM-004T / ADE7758 /
              HLW8032) over HTTPS REST or MQTT/WebSockets.{' '}
              <strong>
                Any mains-electricity installation requires appropriately rated equipment, isolation,
                and qualified electrical personnel.
              </strong>
            </p>
          </div>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-slate-900">Telemetry Source Adapter</h4>
            <p className="text-[11px] text-slate-500">
              In Actual Hardware Feed mode, the virtual appliance engine stops and NEVER fabricates
              offline consumption.
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => onSetDataSourceMode('simulated')}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                hardwareFeed.dataSourceMode === 'simulated'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              Virtual Appliance Simulator
            </button>
            <button
              type="button"
              onClick={() => onSetDataSourceMode('hardware_live')}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                hardwareFeed.dataSourceMode === 'hardware_live'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              Actual Meter Adapter (REST / MQTT)
            </button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
            <div className="text-[10px] font-semibold uppercase text-slate-500">Connection</div>
            <div className="mt-0.5 flex items-center gap-1.5 font-bold text-slate-900">
              <Radio className="h-3.5 w-3.5 text-amber-600" />
              <span>{hardwareFeed.connected ? 'Connected' : 'Disconnected (No Hardware)'}</span>
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
            <div className="text-[10px] font-semibold uppercase text-slate-500">Target Endpoint</div>
            <div className="meter-digits mt-0.5 truncate font-semibold text-slate-800">
              {hardwareFeed.endpointUrl}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
            <div className="text-[10px] font-semibold uppercase text-slate-500">Last Telemetry</div>
            <div className="meter-digits mt-0.5 font-semibold text-slate-800">
              {hardwareFeed.lastPacket
                ? `${hardwareFeed.lastPacket.activePowerW} W · ${hardwareFeed.lastPacket.voltage} V · PF ${hardwareFeed.lastPacket.powerFactor}`
                : 'No packet received'}
            </div>
          </div>
        </div>
      </div>

      {/* Packet Schema & Payload Validator */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-2 flex items-center gap-2">
            <Cpu className="h-4 w-4 text-emerald-600" />
            <h4 className="text-sm font-bold text-slate-900">
              Standardized IoT MeterReadingPacket Interface
            </h4>
          </div>
          <pre className="meter-digits overflow-x-auto rounded-lg border border-slate-200 bg-slate-950 p-3 text-[11px] leading-relaxed text-emerald-300">
{`export interface MeterReadingPacket {
  deviceId: string;       // e.g. "ESP32-HYD-LT1-001"
  timestamp: string;      // ISO-8601 UTC/IST timestamp
  voltage: number;        // RMS Volts (0..500 V)
  current: number;        // RMS Amps (0..200 A)
  activePowerW: number;   // Real Power in Watts
  powerFactor: number;    // 0.00..1.00
  cumulativeKwh: number;  // Lifetime meter register (kWh)
  protocol?: 'rest' | 'mqtt' | 'esp32-ws';
}`}
          </pre>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-sm font-bold text-slate-900">
              Validate / Test Telemetry Ingestion
            </h4>
            <button
              type="button"
              onClick={handleLoadSample}
              className="cursor-pointer text-[11px] font-semibold text-emerald-700 hover:underline"
            >
              Load Fresh ESP32 Sample
            </button>
          </div>
          <textarea
            rows={7}
            value={payloadText}
            onChange={(e) => setPayloadText(e.target.value)}
            className="meter-digits w-full rounded-lg border border-slate-300 bg-slate-50 p-2.5 text-[11px] text-slate-900 focus:border-emerald-500 focus:outline-none"
          />

          {hardwareFeed.validationError && (
            <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-800">
              Validation Error: {hardwareFeed.validationError}
            </div>
          )}
          {feedback && (
            <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}

          <div className="mt-2.5 flex justify-end">
            <button
              type="button"
              onClick={handleIngest}
              className="cursor-pointer rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Validate &amp; Test Packet
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
