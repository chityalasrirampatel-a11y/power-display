import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AirVent,
  Cpu,
  Droplets,
  Flame,
  Laptop,
  Lightbulb,
  PlugZap,
  Power,
  Refrigerator,
  Tv,
  WashingMachine,
  Wind,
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
import { meterBillUrl } from '../engines/meterBill';
import { buildPaymentQrPayload } from '../engines/paymentEngine';
import { SimHero } from './SimHero';
import { SlabBar } from './pay/SlabBar';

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

  // Without a UPI ID there is nothing to pay into, so the code opens this home's bill page instead.
  const inlineQrTarget = inlineQrInfo.isLiveUpiVpa
    ? inlineQrInfo.payload
    : meterBillUrl(activeDeviceId, window.location.origin);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(inlineQrTarget, {
      width: 260,
      margin: 1,
      color: { dark: '#0A1F18', light: '#FFFFFF' },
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
  }, [inlineQrTarget]);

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
    <main>
      <SimHero
        title="Watch units turn into rupees"
        intro="Switch an appliance on. Power flows into the meter, the meter counts units, and the cost follows."
        mode={mode}
        simTimeMs={simTimeMs}
        isPaused={isPaused}
        speedMultiplier={speedMultiplier}
        activeDeviceId={activeDeviceId}
        deviceList={deviceList}
        onSwitchDevice={onSwitchDevice}
        onSwitchMode={onSwitchMode}
        onTogglePause={onTogglePause}
        onSetDemoSpeed={onSetDemoSpeed}
        onRequestReset={onRequestReset}
      />

      <div
        ref={stageRef}
        className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 py-8 sm:py-12 lg:grid-cols-[1fr_300px_1fr] lg:gap-16"
      >
        {/* Dynamic SVG Wiring Layer */}
        {wireLayout && (
          <svg
            className="pointer-events-none absolute inset-0 z-0 hidden h-full w-full lg:block"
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
                    stroke={wire.active ? (isHighLoad ? '#FDE68A' : '#A7F3D0') : '#DBE4DD'}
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
                  stroke={instantLoadW > 0 ? '#6EE7B7' : '#C0CDC4'}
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
                  stroke={isDataFlowing ? '#BAE6FD' : '#DBE4DD'}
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
        <div className="relative z-10 flex flex-col">
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-pine-900">1. Your appliances</h2>
              <p className="text-slate-600">
                {activeCount} of {appliances.length} are on
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSetAllAppliances(activeCount === 0)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-pine-900/25 bg-white px-3 py-1.5 font-semibold text-pine-900 hover:bg-slate-100"
            >
              <Power className="h-4 w-4" aria-hidden="true" />
              {activeCount === 0 ? 'Turn all on' : 'Turn all off'}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2">
            {appliances.map((app) => {
              const Icon = getApplianceIcon(app.name, app.category);
              const isHigh = app.watts >= 1000;
              return (
                <div
                  key={app.id}
                  className="relative flex items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2 transition"
                  style={{
                    borderColor: app.isOn
                      ? isHigh
                        ? '#F59E0B'
                        : '#10B981'
                      : '#DBE4DD',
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
                      className={`h-4.5 w-4.5 shrink-0 ${
                        app.isOn
                          ? isHigh
                            ? 'text-amber-600'
                            : 'text-emerald-600'
                          : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate text-base font-semibold text-pine-900">
                      {app.name}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className="meter-digits text-sm font-bold text-slate-700">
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

        {/* The meter, drawn like the one on the Pay bill page */}
        <section aria-label="Smart meter" className="relative z-10 mx-auto w-full max-w-[330px]">
          <h2 className="mb-3 text-xl font-bold text-pine-900">2. The smart meter</h2>
          <div className="relative">
            <div
              ref={meterInRef}
              className={`absolute top-1/2 -left-2.5 z-20 hidden h-5 w-5 -translate-y-1/2 rounded-full border-4 border-pine-950 lg:block ${
                instantLoadW > 0 ? 'bg-emerald-400' : 'bg-slate-200'
              }`}
            />
            <div
              ref={meterOutRef}
              className={`absolute top-1/2 -right-2.5 z-20 hidden h-5 w-5 -translate-y-1/2 rounded-full border-4 border-pine-950 lg:block ${
                isDataFlowing ? 'bg-emerald-400' : 'bg-slate-200'
              }`}
            />
            <div className="rounded-3xl border-[3px] border-slate-300 bg-[#E9EFEA] p-5">
              <div className="rounded-xl border-8 border-pine-950 bg-lcd px-3 py-2.5 text-pine-950">
                <div className="flex justify-between text-sm font-semibold">
                  <span>Meter reading</span>
                  <span>{isPaused ? 'Paused' : 'kWh'}</span>
                </div>
                <div
                  data-testid="visual-meter-units"
                  className="meter-digits text-right text-3xl font-bold"
                >
                  {cumulativeKwh.toFixed(3).padStart(9, '0')}
                </div>
                <dl className="mt-2 space-y-0.5 border-t-2 border-pine-950/25 pt-2 text-[15px]">
                  {[
                    ['Power now', `${instantLoadW.toLocaleString('en-IN')} W`],
                    ['Supply', `${voltage} V, ${currentAmps.toFixed(2)} A`],
                    ['Today', `${todayKwh.toFixed(3)} units`],
                    ['This month', `${cycleKwh.toFixed(2)} units`],
                  ].map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-2">
                      <dt className="font-medium">{label}</dt>
                      <dd className="meter-digits font-bold">{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div className="mt-4 rounded-lg border-4 border-amber-500 bg-white py-1.5 text-center">
                <div className="text-sm font-semibold text-slate-600">Meter number</div>
                <div className="meter-digits text-lg font-bold text-pine-950">{activeDeviceId}</div>
              </div>
              <div className="mt-4 flex gap-6 font-semibold text-slate-700">
                <span className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full bg-emerald-500" />
                  Power
                </span>
                <span className="flex items-center gap-2">
                  <span
                    className={`h-3 w-3 rounded-full ${impBlink ? 'bg-red-500' : 'bg-red-900/25'}`}
                  />
                  Pulse
                </span>
              </div>
            </div>
            <div className="mx-6 flex justify-evenly rounded-b-lg bg-pine-950 py-2" aria-hidden="true">
              {['a', 'b', 'c', 'd'].map((screw) => (
                <span
                  key={screw}
                  className="flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[#E8C77A]"
                >
                  <span className="h-0.5 w-3 bg-[#6B5522]" />
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Cost and payment */}
        <section aria-label="Live cost" className="relative z-10 mx-auto w-full max-w-md lg:max-w-none">
          <h2 className="mb-3 text-xl font-bold text-pine-900">3. The live cost</h2>
          <div className="relative">
            <div
              ref={costInRef}
              className={`absolute top-1/2 -left-2.5 z-20 hidden h-5 w-5 -translate-y-1/2 rounded-full border-4 border-pine-950 lg:block ${
                isDataFlowing ? 'bg-emerald-400' : 'bg-slate-200'
              }`}
            />
            <div className="overflow-hidden rounded-2xl border border-pine-900/15 bg-white">
              <div className="p-5">
                <p className="text-slate-700">Cost today</p>
                <p
                  data-testid="visual-cost-today"
                  className="text-5xl font-bold text-pine-900 tabular-nums"
                >
                  ₹{todayCostInr.toFixed(2)}
                </p>
                <p className="mt-1 text-slate-700">
                  Each unit now costs ₹{bill.marginalRatePerUnitInr.toFixed(2)}
                </p>
                <p className="mt-4 flex items-baseline justify-between gap-3 border-t border-pine-900/10 pt-3 text-lg">
                  <span className="text-slate-700">Bill this month so far</span>
                  <span
                    data-testid="visual-cost-cycle"
                    className="font-bold text-pine-900 tabular-nums"
                  >
                    ₹{bill.totalPayableInr.toFixed(2)}
                  </span>
                </p>
              </div>

              <div className="bg-pine-900 p-5 text-white">
                <div className="flex items-start gap-4">
                  <button
                    type="button"
                    onClick={onOpenPaymentModal}
                    aria-label="Open the larger QR code and payment options"
                    className="shrink-0 cursor-pointer rounded-lg bg-white p-1"
                  >
                    {inlineQrUrl ? (
                      <img
                        src={inlineQrUrl}
                        alt={
                          inlineQrInfo.isLiveUpiVpa
                            ? `UPI QR for ₹${inlineQrInfo.amountInr.toFixed(2)}`
                            : `QR code that opens the bill page for ${activeDeviceId}`
                        }
                        className="h-26 w-26"
                      />
                    ) : (
                      <span className="block h-26 w-26" />
                    )}
                  </button>
                  <div className="min-w-0">
                    <p className="text-xl font-bold">
                      {inlineQrInfo.isLiveUpiVpa ? 'Scan to pay' : 'Scan to open the bill'}
                    </p>
                    <div
                      role="group"
                      aria-label="Amount to pay"
                      className="mt-2 inline-flex h-10 rounded-lg border border-white/35 p-1"
                    >
                      {(['cycle', 'today'] as const).map((scope) => (
                        <button
                          key={scope}
                          type="button"
                          aria-pressed={payScope === scope}
                          onClick={() => setPayScope(scope)}
                          className={`cursor-pointer rounded-md px-2.5 font-semibold ${
                            payScope === scope
                              ? 'bg-white text-pine-900'
                              : 'text-white hover:bg-white/10'
                          }`}
                        >
                          {scope === 'cycle' ? 'Month' : 'Today'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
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
                  className="mt-4 w-full cursor-pointer rounded-lg bg-white px-4 py-3 text-lg font-bold text-pine-900 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {inlineQrInfo.payable ? (
                    <>
                      Demo payment{' '}
                      <span data-testid="visual-due-amount" className="tabular-nums">
                        ₹{inlineQrInfo.amountInr.toFixed(2)}
                      </span>
                    </>
                  ) : (
                    'Nothing to pay'
                  )}
                </button>
                {recentPaidId && !inlineQrInfo.payable && (
                  <p className="mt-2 text-emerald-50/85">Demo payment done. No money moved.</p>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>

      <section className="mx-auto max-w-6xl px-4 pb-12">
        <div className="rounded-2xl border border-pine-900/15 bg-white p-5 pt-1 sm:p-8 sm:pt-0">
          <SlabBar unitsUsed={cycleKwh} />
          <p className="mt-6 text-slate-600">
            Rates are from the TGSPDCL {financialYear} home tariff
            {tariffStatus === 'verified_live' && ', checked online just now'}. All amounts are
            estimates.
          </p>
        </div>
      </section>
    </main>
  );
}
