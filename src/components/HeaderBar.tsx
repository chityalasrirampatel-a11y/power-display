import {
  Cable,
  Clock,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  TimerReset,
  Zap,
} from 'lucide-react';
import type { DataSourceMode, DemoSpeedMultiplier, SimulationMode } from '../types/meter';
import { formatDurationHms, formatIstClock } from '../engines/timeEngine';

interface HeaderBarProps {
  mode: SimulationMode;
  dataSourceMode: DataSourceMode;
  simTimeMs: number;
  msUntilReset: number;
  isPaused: boolean;
  speedMultiplier: DemoSpeedMultiplier;
  isLeaderTab: boolean;
  onSwitchMode: (mode: SimulationMode) => void;
  onTogglePause: () => void;
  onSetDemoSpeed: (speed: DemoSpeedMultiplier) => void;
  onRequestReset: () => void;
  onOpenSettings: () => void;
  onOpenVisualDemo: () => void;
}

const DEMO_SPEEDS: DemoSpeedMultiplier[] = [1, 60, 600, 3600];

export function HeaderBar({
  mode,
  dataSourceMode,
  simTimeMs,
  msUntilReset,
  isPaused,
  speedMultiplier,
  isLeaderTab,
  onSwitchMode,
  onTogglePause,
  onSetDemoSpeed,
  onRequestReset,
  onOpenSettings,
  onOpenVisualDemo,
}: HeaderBarProps) {
  const clock = formatIstClock(simTimeMs);
  const resetCountdown = formatDurationHms(msUntilReset);

  return (
    <header className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-xs">
      {/* Brand & Virtual Meter Notice */}
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-xs">
          <Zap className="h-5 w-5" />
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-sm font-bold tracking-tight text-slate-900 sm:text-base">
              Smart Electricity Meter
            </h1>
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
              {dataSourceMode === 'hardware_live'
                ? 'HARDWARE ADAPTER (NO DEVICE)'
                : mode === 'demo'
                  ? `DEMO SIM (${speedMultiplier.toLocaleString()}x)`
                  : 'VIRTUAL SIMULATOR'}
            </span>
            <span
              className="hidden items-center gap-1 text-[11px] font-medium text-slate-500 xl:inline-flex"
              title={
                isLeaderTab
                  ? 'This tab holds the active simulation lease (multi-tab duplication prevented).'
                  : 'Synced from primary leader tab via BroadcastChannel.'
              }
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isLeaderTab ? 'bg-emerald-500' : 'bg-sky-500'
                }`}
              />
              {isLeaderTab ? 'Authoritative Tab' : 'Synced Tab'}
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            Hyderabad · TGSPDCL · LT-I Domestic · Estimates only (not actual meter data)
          </p>
        </div>
      </div>

      {/* Simulation IST Clock & Reset Countdown */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
        <div className="flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5 text-emerald-700" />
          <div className="leading-tight">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Sim Clock (IST)
            </div>
            <div className="meter-digits text-xs font-semibold text-slate-900 sm:text-sm">
              {clock.dateStr} · {clock.timeStr}
            </div>
          </div>
        </div>
        <div className="h-6 w-px bg-slate-200" />
        <div className="flex items-center gap-1.5">
          <TimerReset className="h-3.5 w-3.5 text-amber-600" />
          <div className="leading-tight">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Midnight Reset
            </div>
            <div className="meter-digits text-xs font-semibold text-slate-800 sm:text-sm">
              {resetCountdown}
            </div>
          </div>
        </div>
      </div>

      {/* Simulation Controls */}
      <div className="flex flex-wrap items-center gap-2">
        <div
          className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5"
          role="group"
          aria-label="Simulation Mode"
        >
          <button
            type="button"
            onClick={() => onSwitchMode('realtime')}
            className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition ${
              mode === 'realtime'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Real-Time
          </button>
          <button
            type="button"
            onClick={() => onSwitchMode('demo')}
            className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition ${
              mode === 'demo'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Accelerated Demo
          </button>
        </div>

        {mode === 'demo' && (
          <div
            className="inline-flex rounded-lg border border-emerald-200 bg-emerald-50/70 p-0.5"
            role="group"
            aria-label="Demo Speed"
          >
            {DEMO_SPEEDS.map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => onSetDemoSpeed(spd)}
                className={`cursor-pointer rounded-md px-2 py-1 text-xs font-semibold transition ${
                  speedMultiplier === spd
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'text-emerald-900 hover:bg-emerald-100'
                }`}
                title={spd === 3600 ? '1 real second = 1 simulated hour' : `${spd}x speed`}
              >
                {spd.toLocaleString()}×
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={onTogglePause}
          className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
            isPaused
              ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          <span>{isPaused ? 'Resume' : 'Pause'}</span>
        </button>

        <button
          type="button"
          onClick={onRequestReset}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800"
          title={mode === 'demo' ? 'Reset Accelerated Demo' : 'Reset Real-Time Simulation'}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{mode === 'demo' ? 'Reset Demo' : 'Reset'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenVisualDemo}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
          title="Open simplified wired Visual Concept Demo"
        >
          <Cable className="h-3.5 w-3.5" />
          <span>Visual Demo</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
          aria-label="Open settings"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Settings</span>
        </button>
      </div>
    </header>
  );
}
