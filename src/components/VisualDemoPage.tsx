import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AirVent,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Droplets,
  Flame,
  IndianRupee,
  Laptop,
  LayoutDashboard,
  Lightbulb,
  Pause,
  Play,
  PlugZap,
  Power,
  QrCode,
  Radio,
  Refrigerator,
  RotateCcw,
  Tv,
  WashingMachine,
  Wind,
  Zap,
} from 'lucide-react';
import type {
  Appliance,
  ApplianceCategory,
  DemoSpeedMultiplier,
  DeviceMeterRecord,
  PaymentConfig,
  PaymentMethodMode,
  PaymentReceiptRecord,
  PaymentTargetScope,
  SimulationMode,
} from '../types/meter';
import type { BillCalculationResult, TariffSourceStatus } from '../types/tariff';
import { buildPaymentQrPayload } from '../engines/paymentEngine';
import { formatIstClock } from '../engines/timeEngine';

interface VisualDemoPageProps {
  mode: SimulationMode;
  activeDeviceId: string;
  deviceList: DeviceMeterRecord[];
  speedMultiplier: DemoSpeedMultiplier;
  isPaused: boolean;
  simTimeMs: number;
  appliances: Appliance[];
  instantLoadW: number;
  todayKwh: number;
  cycleKwh: number;
  cumulativeKwh: number;
  todayCostInr: number;
  dueTodayInr: number;
  dueCycleInr: number;
  bill: BillCalculationResult;
  tariffStatus: TariffSourceStatus;
  financialYear: string;
  paymentConfig: PaymentConfig;
  onSwitchDevice: (deviceId: string) => void;
  onToggleAppliance: (id: string) => void;
  onSetAllAppliances: (turnOn: boolean) => void;
  onSwitchMode: (mode: SimulationMode) => void;
  onSetDemoSpeed: (speed: DemoSpeedMultiplier) => void;
  onTogglePause: () => void;
  onRequestReset: () => void;
  onOpenDashboard: () => void;
  onOpenPaymentModal: () => void;
  onRecordPayment: (params: {
    deviceId?: string;
    scope: PaymentTargetScope;
    method: PaymentMethodMode;
    amountInr: number;
    unitsKwh: number;
    tierId: string;
  }) => PaymentReceiptRecord | null;
}

interface WirePathData {
  id: string;
  d: string;
  active: boolean;
  watts: number;
}

interface WireLayout {
  width: number;
  height: number;
  applianceWires: WirePathData[];
  busWireD: string;
  meterToCostD: string;
}

const DEMO_SPEEDS: DemoSpeedMultiplier[] = [1, 60, 600, 3600];

function getApplianceIcon(name: string, category: ApplianceCategory) {
  const lower = name.toLowerCase();
  if (lower.includes('fan')) return Wind;
  if (lower.includes('ac') || lower.includes('air conditioner')) return AirVent;
  if (lower.includes('tv') || lower.includes('television')) return Tv;
  if (lower.includes('fridge') || lower.includes('refrigerator')) return Refrigerator;
  if (lower.includes('laptop')) return Laptop;
  if (lower.includes('washing')) return WashingMachine;
  if (lower.includes('heater')) return Flame;
  if (lower.includes('motor')) return Droplets;
  if (lower.includes('led') || lower.includes('light')) return Lightbulb;
  if (category === 'computing') return Cpu;
  return PlugZap;
}

export function VisualDemoPage({
  mode,
  activeDeviceId,
  deviceList,
  speedMultiplier,
  isPaused,
  simTimeMs,
  appliances,
  instantLoadW,
  todayKwh,
  cycleKwh,
  cumulativeKwh,
  todayCostInr,
  dueTodayInr,
  dueCycleInr,
  bill,
  tariffStatus,
  financialYear,
  paymentConfig,
  onSwitchDevice,
  onToggleAppliance,
  onSetAllAppliances,
  onSwitchMode,
  onSetDemoSpeed,
  onTogglePause,
  onRequestReset,
  onOpenDashboard,
  onOpenPaymentModal,
  onRecordPayment,
}: VisualDemoPageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const meterInRef = useRef<HTMLDivElement | null>(null);
  const meterOutRef = useRef<HTMLDivElement | null>(null);
  const costInRef = useRef<HTMLDivElement | null>(null);
  const appPortRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const [wireLayout, setWireLayout] = useState<WireLayout | null>(null);
  const [impBlink, setImpBlink] = useState(false);
  const [payScope, setPayScope] = useState<PaymentTargetScope>(paymentConfig.defaultScope);
  const [inlineQrUrl, setInlineQrUrl] = useState<string>('');
  const [recentPaidId, setRecentPaidId] = useState<string | null>(null);

  const inlineAmountDue = payScope === 'cycle' ? dueCycleInr : dueTodayInr;
  const inlineUnits = payScope === 'cycle' ? bill.units : todayKwh;

  const inlineQrInfo = useMemo(
    () =>
      buildPaymentQrPayload({
        deviceId: activeDeviceId,
        amountInr: inlineAmountDue,
        unitsKwh: inlineUnits,
        tierId: bill.tierId,
        scope: payScope,
        method: 'upi_qr',
        config: paymentConfig,
      }),
    [activeDeviceId, inlineAmountDue, inlineUnits, bill.tierId, payScope, paymentConfig]
  );

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(inlineQrInfo.payload, {
      width: 112,
      margin: 1,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setInlineQrUrl(url);
      })
      .catch(() => {
        if (!cancelled) setInlineQrUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [inlineQrInfo.payload]);

  const clock = formatIstClock(simTimeMs);
  const activeCount = appliances.filter((a) => a.isOn).length;
  const voltage = 230;
  const currentAmps = instantLoadW / voltage;

  // Calibration LED blink effect proportional to live load when running
  useEffect(() => {
    if (isPaused || instantLoadW <= 0) {
      setImpBlink(false);
      return;
    }
    const intervalMs = Math.max(180, Math.min(1100, Math.round(1400 - instantLoadW * 0.45)));
    const id = window.setInterval(() => {
      setImpBlink((prev) => !prev);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [isPaused, instantLoadW]);

  // Measure DOM port coordinates so SVG wires always lock cleanly to terminals across screen sizes
  useLayoutEffect(() => {
    const computeWires = () => {
      const stage = stageRef.current;
      const meterIn = meterInRef.current;
      const meterOut = meterOutRef.current;
      const costIn = costInRef.current;
      if (!stage || !meterIn || !meterOut || !costIn) return;

      const stageRect = stage.getBoundingClientRect();
      const relPoint = (el: HTMLElement) => {
        const r = el.getBoundingClientRect();
        return {
          x: r.left - stageRect.left + r.width / 2,
          y: r.top - stageRect.top + r.height / 2,
        };
      };

      const mIn = relPoint(meterIn);
      const mOut = relPoint(meterOut);
      const cIn = relPoint(costIn);

      // Collector bus x sits midway between appliance ports and meter input on horizontal desktop layout
      const firstValidPort = appliances
        .map((a) => appPortRefs.current[a.id])
        .find((el): el is HTMLDivElement => Boolean(el));

      const firstPt = firstValidPort ? relPoint(firstValidPort) : { x: mIn.x - 100, y: mIn.y };
      const isHorizontal = mIn.x - firstPt.x > 36;
      const busX = isHorizontal ? firstPt.x + (mIn.x - firstPt.x) * 0.56 : mIn.x;

      const applianceWires: WirePathData[] = appliances.map((app) => {
        const portEl = appPortRefs.current[app.id];
        if (!portEl) {
          return { id: app.id, d: '', active: app.isOn, watts: app.watts };
        }
        const p = relPoint(portEl);
        if (isHorizontal) {
          // Smooth curve from appliance right terminal -> shared vertical collector bus at meter input height
          const ctrl1X = p.x + (busX - p.x) * 0.55;
          const d = `M ${p.x.toFixed(1)} ${p.y.toFixed(1)} C ${ctrl1X.toFixed(1)} ${p.y.toFixed(1)}, ${busX.toFixed(1)} ${mIn.y.toFixed(1)}, ${busX.toFixed(1)} ${mIn.y.toFixed(1)}`;
          return { id: app.id, d, active: app.isOn && app.watts > 0, watts: app.watts };
        }
        // Vertical stacked mobile path
        const midY = p.y + (mIn.y - p.y) * 0.55;
        const d = `M ${p.x.toFixed(1)} ${p.y.toFixed(1)} C ${p.x.toFixed(1)} ${midY.toFixed(1)}, ${mIn.x.toFixed(1)} ${midY.toFixed(1)}, ${mIn.x.toFixed(1)} ${mIn.y.toFixed(1)}`;
        return { id: app.id, d, active: app.isOn && app.watts > 0, watts: app.watts };
      });

      const busWireD = isHorizontal
        ? `M ${busX.toFixed(1)} ${mIn.y.toFixed(1)} L ${mIn.x.toFixed(1)} ${mIn.y.toFixed(1)}`
        : '';

      const meterToCostHorizontal = cIn.x - mOut.x > 24;
      const meterToCostD = meterToCostHorizontal
        ? `M ${mOut.x.toFixed(1)} ${mOut.y.toFixed(1)} C ${(mOut.x + (cIn.x - mOut.x) * 0.45).toFixed(1)} ${mOut.y.toFixed(1)}, ${(mOut.x + (cIn.x - mOut.x) * 0.55).toFixed(1)} ${cIn.y.toFixed(1)}, ${cIn.x.toFixed(1)} ${cIn.y.toFixed(1)}`
        : `M ${mOut.x.toFixed(1)} ${mOut.y.toFixed(1)} C ${mOut.x.toFixed(1)} ${(mOut.y + (cIn.y - mOut.y) * 0.5).toFixed(1)}, ${cIn.x.toFixed(1)} ${(mOut.y + (cIn.y - mOut.y) * 0.5).toFixed(1)}, ${cIn.x.toFixed(1)} ${cIn.y.toFixed(1)}`;

      setWireLayout({
        width: stageRect.width,
        height: stageRect.height,
        applianceWires,
        busWireD,
        meterToCostD,
      });
    };

    computeWires();
    const ro = new ResizeObserver(() => computeWires());
    if (stageRef.current) ro.observe(stageRef.current);
    window.addEventListener('resize', computeWires);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', computeWires);
    };
  }, [appliances, mode, speedMultiplier]);

  const isPowerFlowing = !isPaused && instantLoadW > 0;
  const isDataFlowing = !isPaused;

  return (
    <div className="mx-auto flex min-h-screen max-w-[1500px] flex-col gap-3 bg-[#F6F8F7] p-2.5 sm:p-4 lg:h-screen lg:overflow-hidden">
      {/* Compact Presentation Control Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
            <Zap className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-sm font-bold text-slate-900 sm:text-base">
                Smart Electricity Meter — Live Interactive Demo
              </h1>
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                {mode === 'demo' ? `Demo ${speedMultiplier.toLocaleString()}×` : 'Real-Time 1×'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              {clock.dateStr} · {clock.timeStr} IST · Toggle appliances on the left to watch power
              flow into the meter and update live billing on the right
            </p>
          </div>
        </div>

        {/* Speed & Playback Controls for Live Explaining */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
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
              Demo Speed
            </button>
          </div>

          {mode === 'demo' && (
            <div className="inline-flex rounded-lg border border-emerald-200 bg-emerald-50/70 p-0.5">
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
                >
                  {spd.toLocaleString()}×
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={onTogglePause}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            <span>{isPaused ? 'Resume' : 'Pause'}</span>
          </button>

          <button
            type="button"
            onClick={onRequestReset}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={onOpenDashboard}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
          >
            <LayoutDashboard className="h-3.5 w-3.5 text-emerald-400" />
            <span>Full Dashboard &amp; Analytics</span>
          </button>
        </div>
      </header>

      {/* Main 3-Stage Wired Diagram Stage */}
      <div
        ref={stageRef}
        className="relative grid min-h-0 flex-1 grid-cols-1 items-center gap-6 rounded-2xl border border-slate-200 bg-white/90 p-3.5 shadow-xs lg:grid-cols-[minmax(285px,1.05fr)_84px_minmax(280px,0.95fr)_84px_minmax(285px,1.05fr)] lg:gap-0 lg:p-5"
      >
        {/* Dynamic SVG Wiring Layer */}
        {wireLayout && (
          <svg
            className="pointer-events-none absolute inset-0 z-0 h-full w-full"
            viewBox={`0 0 ${wireLayout.width} ${wireLayout.height}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <filter id="glow-emerald" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="2.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Left Wires: Individual Appliances -> Bus */}
            {wireLayout.applianceWires.map((wire) => {
              if (!wire.d) return null;
              const isHighLoad = wire.watts >= 1000;
              const activeStroke = isHighLoad ? '#F59E0B' : '#10B981';
              const flowDuration = `${Math.max(0.55, 1.6 - wire.watts / 2000).toFixed(2)}s`;
              return (
                <g key={wire.id}>
                  {/* Insulated base cable */}
                  <path
                    d={wire.d}
                    fill="none"
                    stroke={wire.active ? (isHighLoad ? '#FDE68A' : '#A7F3D0') : '#E2E8F0'}
                    strokeWidth={wire.active ? 4 : 2.5}
                    strokeLinecap="round"
                  />
                  {/* Animated live current flow */}
                  {wire.active && !isPaused && (
                    <path
                      d={wire.d}
                      fill="none"
                      stroke={activeStroke}
                      strokeWidth={3}
                      strokeLinecap="round"
                      className="wire-flow-active"
                      style={{ ['--flow-duration' as string]: flowDuration }}
                      filter="url(#glow-emerald)"
                    />
                  )}
                </g>
              );
            })}

            {/* Collector Bus -> Smart Meter Input Terminal */}
            {wireLayout.busWireD && (
              <g>
                <path
                  d={wireLayout.busWireD}
                  fill="none"
                  stroke={instantLoadW > 0 ? '#6EE7B7' : '#CBD5E1'}
                  strokeWidth={instantLoadW > 0 ? 7 : 5}
                  strokeLinecap="round"
                />
                {isPowerFlowing && (
                  <path
                    d={wireLayout.busWireD}
                    fill="none"
                    stroke="#059669"
                    strokeWidth={4.5}
                    strokeLinecap="round"
                    className="wire-flow-active"
                    style={{ ['--flow-duration' as string]: '0.6s' }}
                  />
                )}
              </g>
            )}

            {/* Right Wire: Smart Meter Output -> Total Cost Display */}
            {wireLayout.meterToCostD && (
              <g>
                <path
                  d={wireLayout.meterToCostD}
                  fill="none"
                  stroke={isDataFlowing ? '#BAE6FD' : '#E2E8F0'}
                  strokeWidth={6}
                  strokeLinecap="round"
                />
                {isDataFlowing && (
                  <path
                    d={wireLayout.meterToCostD}
                    fill="none"
                    stroke={instantLoadW > 0 ? '#059669' : '#0284C7'}
                    strokeWidth={3.5}
                    strokeLinecap="round"
                    className="data-flow-active"
                    filter="url(#glow-emerald)"
                  />
                )}
              </g>
            )}
          </svg>
        )}

        {/* STAGE 1 (LEFT): All 10 Household Appliances */}
        <div className="relative z-10 flex h-full min-h-0 flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/85 p-2.5">
          <div className="mb-1.5 flex items-center justify-between px-1">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                1. Home Appliances ({activeCount}/{appliances.length} ON)
              </div>
              <div className="text-[10px] text-slate-500">
                Click switches to draw power into meter
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSetAllAppliances(activeCount === 0)}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Power className="h-2.5 w-2.5" />
              {activeCount === 0 ? 'All On' : 'All Off'}
            </button>
          </div>

          <div className="slim-scroll grid flex-1 grid-cols-1 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-2 lg:grid-cols-1">
            {appliances.map((app) => {
              const Icon = getApplianceIcon(app.name, app.category);
              const isHigh = app.watts >= 1000;
              return (
                <div
                  key={app.id}
                  className="relative flex items-center justify-between gap-2 rounded-lg border bg-white px-2.5 py-1.5 transition"
                  style={{
                    borderColor: app.isOn
                      ? isHigh
                        ? '#F59E0B'
                        : '#10B981'
                      : '#E2E8F0',
                  }}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={app.isOn}
                      aria-label={`Toggle ${app.name}`}
                      onClick={() => onToggleAppliance(app.id)}
                      className={`relative inline-flex h-4.5 w-8 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                        app.isOn
                          ? isHigh
                            ? 'bg-amber-500'
                            : 'bg-emerald-600'
                          : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                          app.isOn ? 'translate-x-4' : 'translate-x-0.5'
                        }`}
                      />
                    </button>

                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        app.isOn
                          ? isHigh
                            ? 'text-amber-600'
                            : 'text-emerald-600'
                          : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate text-xs font-semibold text-slate-900">
                      {app.name}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className="meter-digits text-[11px] font-bold text-slate-700">
                      {app.watts.toLocaleString('en-IN')} W
                    </span>
                    {/* Output wire terminal dot */}
                    <div
                      ref={(el) => {
                        appPortRefs.current[app.id] = el;
                      }}
                      className={`h-2.5 w-2.5 rounded-full border-2 ${
                        app.isOn
                          ? isHigh
                            ? 'border-amber-600 bg-amber-400'
                            : 'border-emerald-700 bg-emerald-400'
                          : 'border-slate-400 bg-slate-200'
                      }`}
                      title={app.isOn ? `Sending ${app.watts} W to meter` : 'Switch OFF'}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Spacer column 1 for left wires on desktop */}
        <div className="hidden lg:flex lg:items-end lg:justify-center lg:self-center">
          <span className="rounded-full border border-slate-200 bg-white/95 px-2 py-0.5 text-[10px] font-bold text-slate-600 shadow-xs">
            AC Load →
          </span>
        </div>

        {/* STAGE 2 (CENTER): Realistic Smart Electricity Meter */}
        <div className="relative z-10 mx-auto w-full max-w-[330px]">
          {/* Left incoming terminal lug */}
          <div
            ref={meterInRef}
            className={`absolute top-1/2 -left-2 z-20 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full border-2 shadow-xs ${
              instantLoadW > 0
                ? 'border-emerald-700 bg-emerald-400'
                : 'border-slate-400 bg-slate-200'
            }`}
            title="Power Input Terminal (Phase & Neutral)"
          >
            <div className="h-1.5 w-1.5 rounded-full bg-slate-900" />
          </div>

          {/* Right outgoing telemetry/cost wire terminal lug */}
          <div
            ref={meterOutRef}
            className={`absolute top-1/2 -right-2 z-20 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full border-2 shadow-xs ${
              isDataFlowing
                ? 'border-sky-700 bg-emerald-400'
                : 'border-slate-400 bg-slate-200'
            }`}
            title="Real-Time Telemetry Output to Billing Display"
          >
            <div className="h-1.5 w-1.5 rounded-full bg-slate-900" />
          </div>

          {/* Realistic Meter Body */}
          <div className="rounded-2xl border-2 border-slate-300 bg-gradient-to-b from-slate-100 via-white to-slate-200 p-3.5 shadow-lg">
            {/* Top Mounting Tab & Unique Device ID Switcher */}
            <div className="mb-2 border-b border-slate-300/80 pb-2">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-extrabold tracking-widest text-slate-800">
                    2. SMART ENERGY METER
                  </div>
                  <div className="text-[10px] font-semibold text-slate-500">
                    TGSPDCL · 1-PH 230V 50Hz
                  </div>
                </div>
                <span className="meter-digits rounded border border-emerald-500/40 bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-emerald-300">
                  {activeDeviceId}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                <span className="text-[9px] font-bold uppercase text-slate-500">Device:</span>
                {deviceList.map((dev) => (
                  <button
                    key={dev.deviceId}
                    type="button"
                    onClick={() => onSwitchDevice(dev.deviceId)}
                    className={`meter-digits cursor-pointer rounded px-1.5 py-0.5 text-[9px] font-bold transition ${
                      dev.deviceId === activeDeviceId
                        ? 'bg-emerald-600 text-white'
                        : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                    title={dev.label}
                  >
                    {dev.deviceId.replace('PWR-HYD-', '#')}
                  </button>
                ))}
              </div>
            </div>

            {/* Physical Meter Recessed Backlit LCD Screen */}
            <div className="rounded-xl border-4 border-slate-700 bg-[#0B221B] p-3 text-[#6EE7B7] shadow-inner">
              <div className="flex items-center justify-between text-[10px] font-semibold tracking-wider text-emerald-300/80">
                <span>CUMULATIVE UNITS</span>
                <span>IST · {isPaused ? 'HOLD' : 'RUN'}</span>
              </div>

              {/* Main Real-Meter Units Register */}
              <div className="my-1.5 flex items-baseline justify-between rounded bg-[#071813] px-2.5 py-2">
                <span
                  data-testid="visual-meter-units"
                  className="meter-digits text-2xl font-bold tracking-tight text-[#A7F3D0] sm:text-3xl"
                >
                  {cumulativeKwh.toFixed(3).padStart(9, '0')}
                </span>
                <span className="text-xs font-bold text-emerald-400">kWh</span>
              </div>

              {/* Secondary LCD Lines: Today Units, Active Watts, Voltage & Amps */}
              <div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-emerald-800/70 pt-2 text-[11px]">
                <div>
                  <div className="text-[9px] uppercase text-emerald-400/75">Today Units</div>
                  <div className="meter-digits font-bold text-emerald-200">
                    {todayKwh.toFixed(3)} kWh
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[9px] uppercase text-emerald-400/75">Active Load</div>
                  <div className="meter-digits font-bold text-amber-300">
                    {instantLoadW.toLocaleString('en-IN')} W
                  </div>
                </div>
                <div>
                  <div className="text-[9px] uppercase text-emerald-400/75">Line Supply</div>
                  <div className="meter-digits font-semibold text-emerald-200">
                    {voltage}V · {currentAmps.toFixed(2)}A
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[9px] uppercase text-emerald-400/75">Cycle Units</div>
                  <div className="meter-digits font-semibold text-emerald-200">
                    {cycleKwh.toFixed(3)} u
                  </div>
                </div>
              </div>
            </div>

            {/* Meter Front Panel LEDs (PWR / IMP PULSE / DATA TX) */}
            <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-300 bg-slate-100 px-3 py-2">
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 shadow-[0_0_6px_#10B981]" />
                <span className="text-[10px] font-bold text-slate-700">PWR</span>
              </div>

              <div className="flex items-center gap-1.5">
                <span
                  className={`h-2.5 w-2.5 rounded-full transition-opacity ${
                    impBlink
                      ? 'bg-rose-500 shadow-[0_0_8px_#EF4444]'
                      : 'bg-rose-950/30'
                  }`}
                />
                <span className="text-[10px] font-bold text-slate-700">IMP 3200/kWh</span>
              </div>

              <div className="flex items-center gap-1.5">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    isDataFlowing
                      ? 'animate-meter-pulse bg-sky-500 shadow-[0_0_6px_#0EA5E9]'
                      : 'bg-slate-300'
                  }`}
                />
                <span className="text-[10px] font-bold text-slate-700">TX</span>
              </div>
            </div>

            {/* Bottom Meter Screw Terminal Block */}
            <div className="mt-2.5 grid grid-cols-4 gap-1.5 rounded-lg border border-slate-300 bg-slate-800 px-2.5 py-2 text-center">
              {['L-IN', 'N-IN', 'N-OUT', 'DATA'].map((lbl) => (
                <div key={lbl} className="flex flex-col items-center gap-1">
                  <div className="flex h-3.5 w-3.5 items-center justify-center rounded-full border border-amber-300/70 bg-amber-200">
                    <div className="h-0.5 w-2 bg-slate-700" />
                  </div>
                  <span className="text-[9px] font-bold text-slate-300">{lbl}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Spacer column 2 for meter -> cost wire on desktop */}
        <div className="hidden lg:flex lg:items-center lg:justify-center">
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 shadow-xs">
            Units Data →
          </span>
        </div>

        {/* STAGE 3 (RIGHT): Connected Total Cost Display */}
        <div className="relative z-10 mx-auto w-full max-w-[360px] lg:max-w-none">
          {/* Left incoming wire terminal */}
          <div
            ref={costInRef}
            className={`absolute top-1/2 -left-2 z-20 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full border-2 shadow-xs ${
              isDataFlowing
                ? 'border-emerald-700 bg-emerald-400'
                : 'border-slate-400 bg-slate-200'
            }`}
            title="Live Telemetry Input from Smart Meter"
          >
            <div className="h-1.5 w-1.5 rounded-full bg-slate-900" />
          </div>

          <div className="rounded-2xl border-2 border-emerald-200 bg-white p-4 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white">
                  <IndianRupee className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-800">
                    3. Live Cost Display
                  </div>
                  <div className="text-[10px] font-semibold text-slate-500">
                    TGSPDCL {financialYear} · {tariffStatus === 'verified_live' ? 'Verified Live' : 'Verified Cached'}
                  </div>
                </div>
              </div>
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                ESTIMATE
              </span>
            </div>

            {/* Big Primary Cost Screen */}
            <div className="my-3 rounded-xl bg-slate-900 p-3.5 text-white">
              <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-300">
                <span>TODAY&apos;S ENERGY COST</span>
                <span className="flex items-center gap-1 text-[10px]">
                  <Radio className="h-3 w-3" />
                  {isDataFlowing ? 'Live Sync' : 'Paused'}
                </span>
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl font-bold text-emerald-400">₹</span>
                <span
                  data-testid="visual-cost-today"
                  className="meter-digits text-3xl font-bold tracking-tight text-white sm:text-4xl"
                >
                  {todayCostInr.toFixed(2)}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-300">
                <span>Active rate: ₹{bill.marginalRatePerUnitInr.toFixed(2)} / unit</span>
                <span className="meter-digits text-emerald-300">{todayKwh.toFixed(3)} kWh today</span>
              </div>
            </div>

            {/* Monthly Cycle Estimate & Active Tariff Slab */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-[10px] font-bold uppercase text-slate-500">
                  Monthly Cycle Est.
                </div>
                <div
                  data-testid="visual-cost-cycle"
                  className="meter-digits mt-0.5 text-xl font-bold text-slate-900"
                >
                  ₹{bill.totalPayableInr.toFixed(2)}
                </div>
                <div className="meter-digits text-[10px] text-slate-500">
                  {cycleKwh.toFixed(2)} u this cycle
                </div>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                <div className="text-[10px] font-bold uppercase text-emerald-800">
                  Active Tariff Slab
                </div>
                <div className="mt-0.5 text-sm font-bold text-slate-900">{bill.tierId}</div>
                <div className="truncate text-[10px] text-slate-600">
                  {bill.nextThresholdUnits
                    ? `${bill.unitsToNextThreshold?.toFixed(1)} u to ${bill.nextThresholdUnits}u slab`
                    : 'Top slab (>800 u)'}
                </div>
              </div>
            </div>

            {/* Embedded Scan & Pay UPI / BBPS Terminal */}
            <div className="mt-2.5 rounded-xl border border-emerald-200 bg-emerald-50/45 p-2.5">
              <div className="mb-1.5 flex items-center justify-between gap-1">
                <span className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wide text-emerald-900">
                  <QrCode className="h-3 w-3 text-emerald-700" />
                  Scan &amp; Pay Display
                </span>
                <div className="inline-flex rounded border border-slate-200 bg-white p-0.5 text-[10px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setPayScope('cycle')}
                    className={`cursor-pointer rounded px-1.5 py-0.5 ${
                      payScope === 'cycle'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Cycle
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayScope('today')}
                    className={`cursor-pointer rounded px-1.5 py-0.5 ${
                      payScope === 'today'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Today
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onOpenPaymentModal}
                  className="shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-white p-1 shadow-xs transition hover:border-emerald-400"
                  title="Click to enlarge QR code or set UPI ID / TGSPDCL Service No."
                >
                  {inlineQrUrl ? (
                    <img
                      src={inlineQrUrl}
                      alt={`UPI QR for ₹${inlineQrInfo.amountInr.toFixed(2)}`}
                      className="h-18 w-18"
                    />
                  ) : (
                    <div className="flex h-18 w-18 items-center justify-center text-[10px] text-slate-400">
                      QR
                    </div>
                  )}
                </button>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-baseline justify-between gap-1">
                    <span className="text-[10px] font-semibold text-slate-600">
                      {payScope === 'cycle' ? 'Cycle Due' : 'Today Due'}
                    </span>
                    <span
                      data-testid="visual-due-amount"
                      className="meter-digits text-sm font-bold text-slate-900"
                    >
                      ₹{inlineQrInfo.amountInr.toFixed(2)}
                    </span>
                  </div>

                  <div className="text-[10px] font-medium text-slate-500">
                    {inlineQrInfo.isLiveUpiVpa
                      ? `Live UPI (${activeDeviceId})`
                      : `Device ID: ${activeDeviceId}`}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={!inlineQrInfo.payable}
                      onClick={() => {
                        const rec = onRecordPayment({
                          deviceId: activeDeviceId,
                          scope: payScope,
                          method: 'upi_qr',
                          amountInr: inlineQrInfo.amountInr,
                          unitsKwh: inlineUnits,
                          tierId: bill.tierId,
                        });
                        if (rec) setRecentPaidId(rec.id);
                      }}
                      className="cursor-pointer rounded-md bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                    >
                      {inlineQrInfo.payable ? 'Pay Now ✓' : 'Paid ✓'}
                    </button>
                    <button
                      type="button"
                      onClick={onOpenPaymentModal}
                      className="cursor-pointer rounded-md border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Pay by Device ID
                    </button>
                  </div>
                </div>
              </div>

              {recentPaidId && !inlineQrInfo.payable && (
                <div className="mt-1.5 flex items-center gap-1 text-[10px] font-bold text-emerald-800">
                  <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                  <span>Paid ({recentPaidId}) · Live due resumes as units grow</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Simple 3-Step Presenter Footer */}
      <footer className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs text-slate-700 shadow-xs sm:gap-4">
        <span className="font-semibold text-slate-900">
          <strong className="text-emerald-700">1.</strong> Appliances draw live Watts (W)
        </span>
        <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
        <span className="font-semibold text-slate-900">
          <strong className="text-emerald-700">2.</strong> Smart Meter integrates Units (kWh)
        </span>
        <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
        <span className="font-semibold text-slate-900">
          <strong className="text-emerald-700">3.</strong> Billing Display converts Units into ₹ INR
          in real time
        </span>
      </footer>
    </div>
  );
}
