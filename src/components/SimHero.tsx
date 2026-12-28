import { Pause, Play, RotateCcw, SlidersHorizontal } from 'lucide-react';
import type { DemoSpeedMultiplier, DeviceMeterRecord, SimulationMode } from '../types/meter';
import { formatIstClock } from '../engines/timeEngine';

interface SimHeroProps {
  title: string;
  intro: string;
  mode: SimulationMode;
  simTimeMs: number;
  isPaused: boolean;
  speedMultiplier: DemoSpeedMultiplier;
  noMeterConnected?: boolean;
  activeDeviceId: string;
  deviceList: DeviceMeterRecord[];
  onSwitchDevice: (deviceId: string) => void;
  onSwitchMode: (mode: SimulationMode) => void;
  onTogglePause: () => void;
  onSetDemoSpeed: (speed: DemoSpeedMultiplier) => void;
  onRequestReset: () => void;
  onOpenSettings?: () => void;
}

const DEMO_SPEEDS: DemoSpeedMultiplier[] = [1, 60, 600, 3600];

const BUTTON =
  'inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-white/35 px-4 font-semibold hover:bg-white/10';

const segment = (selected: boolean) =>
  `h-full cursor-pointer rounded-md px-3 font-semibold ${
    selected ? 'bg-white text-pine-900' : 'text-white hover:bg-white/10'
  }`;

/** The green heading band shared by the Live meter and Dashboard pages. */
export function SimHero({
  title,
  intro,
  mode,
  simTimeMs,
  isPaused,
  speedMultiplier,
  noMeterConnected = false,
  activeDeviceId,
  deviceList,
  onSwitchDevice,
  onSwitchMode,
  onTogglePause,
  onSetDemoSpeed,
  onRequestReset,
  onOpenSettings,
}: SimHeroProps) {
  const clock = formatIstClock(simTimeMs);

  return (
    <header className="bg-pine-900 text-white">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
          <div className="max-w-xl">
            <h1 className="text-4xl leading-[1.05] font-bold text-balance sm:text-5xl">{title}</h1>
            <p className="mt-3 text-lg text-emerald-50/85">{intro}</p>
          </div>
          <label className="block w-full font-semibold sm:w-72">
            Meter number
            <select
              value={activeDeviceId}
              onChange={(e) => onSwitchDevice(e.target.value)}
              className="meter-digits mt-1.5 block w-full cursor-pointer rounded-lg border-4 border-pine-950 bg-lcd px-3 py-2.5 text-lg font-bold text-pine-950 focus:outline-3 focus:outline-offset-2 focus:outline-white"
            >
              {deviceList.map((dev) => (
                <option key={dev.deviceId} value={dev.deviceId}>
                  {dev.deviceId}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-7 flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Clock speed"
            className="inline-flex h-11 rounded-lg border border-white/35 p-1"
          >
            <button
              type="button"
              aria-pressed={mode === 'realtime'}
              onClick={() => onSwitchMode('realtime')}
              className={segment(mode === 'realtime')}
            >
              Real time
            </button>
            <button
              type="button"
              aria-pressed={mode === 'demo'}
              onClick={() => onSwitchMode('demo')}
              className={segment(mode === 'demo')}
            >
              Fast demo
            </button>
          </div>
          {mode === 'demo' && (
            <div
              role="group"
              aria-label="Fast demo speed"
              className="inline-flex h-11 rounded-lg border border-white/35 p-1"
            >
              {DEMO_SPEEDS.map((speed) => (
                <button
                  key={speed}
                  type="button"
                  aria-pressed={speedMultiplier === speed}
                  onClick={() => onSetDemoSpeed(speed)}
                  className={segment(speedMultiplier === speed)}
                >
                  {speed.toLocaleString('en-IN')}×
                </button>
              ))}
            </div>
          )}
          <button type="button" onClick={onTogglePause} className={BUTTON}>
            {isPaused ? (
              <Play className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Pause className="h-4 w-4" aria-hidden="true" />
            )}
            {isPaused ? 'Resume' : 'Pause'}
          </button>
          <button type="button" onClick={onRequestReset} className={BUTTON}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reset
          </button>
          {onOpenSettings && (
            <button type="button" onClick={onOpenSettings} className={BUTTON}>
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              Settings
            </button>
          )}
        </div>
        <p className="mt-4 text-emerald-50/85">
          {noMeterConnected
            ? 'Actual Meter mode is on, but no meter has sent a reading.'
            : 'Simulated home, not a real meter.'}{' '}
          <span className="tabular-nums">
            {clock.dateStr}, {clock.timeStr} IST
          </span>
        </p>
      </div>
    </header>
  );
}
