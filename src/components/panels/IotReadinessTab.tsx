import { useState } from 'react';
import { createSampleEsp32Packet, validateMeterReadingPacket } from '../../engines/iotAdapter';

const SAMPLE = JSON.stringify(createSampleEsp32Packet('PWR-HYD-1001'), null, 2);

/** The dashboard is a simulator. Real readings are shown on the "Real meter" page. */
export function IotReadinessTab() {
  const [text, setText] = useState(SAMPLE);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const check = () => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      setResult({ ok: false, message: 'This is not complete JSON. Copy the whole line, from { to }.' });
      return;
    }
    const { valid, errors } = validateMeterReadingPacket(parsed);
    setResult(
      valid
        ? { ok: true, message: 'The website would accept this reading.' }
        : { ok: false, message: errors.join(' ') }
    );
  };

  return (
    <div className="grid grid-cols-1 gap-4 text-[15px] lg:grid-cols-2">
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <h4 className="text-lg font-bold text-slate-900">Connect a real meter</h4>
        <p className="mt-1.5 leading-relaxed text-slate-700">
          This dashboard only shows the simulator. A real ESP32 meter sends its readings over Wi-Fi,
          and they appear on the{' '}
          <a href="#meter" className="font-semibold text-emerald-700 underline">
            Real meter page
          </a>
          .
        </p>
        <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 leading-relaxed text-amber-950">
          <strong>Mains electricity can kill.</strong> Any 230 V wiring needs an earth wire, a 30 mA
          RCCB and a qualified person checking it.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <label htmlFor="reading-check" className="text-lg font-bold text-slate-900">
          Check a reading from the ESP32
        </label>
        <p className="mt-1 text-slate-700">
          Paste one line from the Arduino Serial Monitor. Nothing is saved.
        </p>
        <textarea
          id="reading-check"
          rows={7}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setResult(null);
          }}
          className="meter-digits mt-2 w-full rounded-lg border border-slate-300 bg-slate-50 p-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
        />
        {result && (
          <p
            role="status"
            className={`mt-2 rounded-lg border px-3 py-2 font-semibold ${
              result.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {result.message}
          </p>
        )}
        <button
          type="button"
          onClick={check}
          className="mt-2.5 cursor-pointer rounded-lg bg-pine-900 px-4 py-2 font-semibold text-white hover:bg-pine-950"
        >
          Check this reading
        </button>
      </div>
    </div>
  );
}
