import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Gauge,
  IndianRupee,
  QrCode,
  ShieldAlert,
} from 'lucide-react';
import type { DeviceMeterRecord, HardwareFeedState } from '../types/meter';
import type { BillCalculationResult, TariffSourceStatus } from '../types/tariff';

interface MeterDisplaysProps {
  activeDeviceId: string;
  deviceList: DeviceMeterRecord[];
  todayKwh: number;
  instantLoadW: number;
  cumulativeKwh: number;
  sanctionedLoadKw: number;
  activeAppliancesCount: number;
  totalAppliancesCount: number;
  isPaused: boolean;
  todayCostInr: number;
  todayPureUsageCostInr: number;
  repricingDeltaInr: number;
  dueCycleInr: number;
  bill: BillCalculationResult;
  tariffStatus: TariffSourceStatus;
  tariffStatusLabel: string;
  datasetVersion: string;
  financialYear: string;
  hardwareFeed: HardwareFeedState;
  onOpenTariffPanel: () => void;
  onOpenPaymentModal: () => void;
  onSwitchDevice: (deviceId: string) => void;
}

export function MeterDisplays({
  activeDeviceId,
  deviceList,
  todayKwh,
  instantLoadW,
  cumulativeKwh,
  sanctionedLoadKw,
  activeAppliancesCount,
  totalAppliancesCount,
  isPaused,
  todayCostInr,
  todayPureUsageCostInr,
  repricingDeltaInr,
  dueCycleInr,
  bill,
  tariffStatus,
  tariffStatusLabel,
  datasetVersion,
  financialYear,
  hardwareFeed,
  onOpenTariffPanel,
  onOpenPaymentModal,
  onSwitchDevice,
}: MeterDisplaysProps) {
  const isHardwareNoStream =
    hardwareFeed.dataSourceMode === 'hardware_live' && !hardwareFeed.lastPacket;
  const loadPct = Math.min(999, (instantLoadW / (Math.max(0.5, sanctionedLoadKw) * 1000)) * 100);
  const overload = instantLoadW > sanctionedLoadKw * 1000;

  const statusBadgeClass =
    tariffStatus === 'verified_live'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
      : tariffStatus === 'offline_cached'
        ? 'border-sky-200 bg-sky-50 text-sky-800'
        : 'border-amber-300 bg-amber-50 text-amber-900';

  return (
    <section
      className="grid grid-cols-1 gap-3 lg:grid-cols-2"
      aria-label="Primary Smart Meter Displays"
    >
      {/* DISPLAY 1: Consumption, Instantaneous Load & Cumulative Meter Reading */}
      <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gauge className="h-4 w-4 text-emerald-600" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Display 1 · Consumption &amp; Load
            </span>
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <select
              aria-label="Select active Smart Meter Device ID"
              value={activeDeviceId}
              onChange={(e) => onSwitchDevice(e.target.value)}
              className="meter-digits min-w-0 cursor-pointer rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-bold text-slate-800 focus:border-emerald-500 focus:outline-none"
            >
              {deviceList.map((dev) => (
                <option key={dev.deviceId} value={dev.deviceId}>
                  {dev.deviceId} · {dev.label.split('(')[0].trim()}
                </option>
              ))}
            </select>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
              <span
                className={`h-2 w-2 rounded-full ${
                  isHardwareNoStream
                    ? 'bg-amber-500'
                    : isPaused
                      ? 'bg-amber-500'
                      : instantLoadW > 0
                        ? 'animate-meter-pulse bg-emerald-500'
                        : 'bg-slate-400'
                }`}
              />
              {isHardwareNoStream
                ? 'No Hardware Stream'
                : isPaused
                  ? 'Paused'
                  : `${activeAppliancesCount}/${totalAppliancesCount} Active`}
            </span>
          </div>
        </div>

        {/* Main Today kWh Digital Well */}
        <div className="my-2.5 flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-emerald-200/80 bg-emerald-50/45 px-3.5 py-2.5">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-900/75">
              Today&apos;s Consumed Units
            </div>
            <div className="flex items-baseline gap-1.5">
              <span
                data-testid="display-today-kwh"
                className="meter-digits text-3xl font-bold text-slate-900 sm:text-4xl"
              >
                {todayKwh.toFixed(3)}
              </span>
              <span className="text-sm font-bold text-emerald-800">kWh (Units)</span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] font-medium text-slate-500">1 kWh = 1 Unit</div>
            <div className="meter-digits text-xs font-semibold text-slate-700">
              {instantLoadW > 0
                ? `+${(instantLoadW / 1000).toFixed(3)} u/hr pace`
                : '0.000 u/hr pace'}
            </div>
          </div>
        </div>

        {/* Secondary Digital Readouts: Instantaneous Load & Cumulative Reading */}
        <div className="grid grid-cols-2 gap-2.5">
          <div
            className={`rounded-lg border px-3 py-2 ${
              overload
                ? 'border-amber-300 bg-amber-50/70'
                : 'border-slate-200 bg-slate-50/80'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span>Instantaneous Load</span>
              {overload && <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />}
            </div>
            <div className="mt-0.5 flex items-baseline justify-between gap-1">
              <span
                data-testid="display-instant-watts"
                className="meter-digits text-lg font-bold text-slate-900 sm:text-xl"
              >
                {instantLoadW.toLocaleString('en-IN')} <span className="text-xs font-semibold">W</span>
              </span>
              <span
                className={`meter-digits text-[11px] font-semibold ${
                  overload ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {loadPct.toFixed(0)}% of {sanctionedLoadKw.toFixed(1)} kW
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span>Cumulative Meter</span>
              <Activity className="h-3.5 w-3.5 text-slate-400" />
            </div>
            <div className="mt-0.5 flex items-baseline justify-between gap-1">
              <span
                data-testid="display-cumulative-kwh"
                className="meter-digits text-lg font-bold text-slate-900 sm:text-xl"
              >
                {cumulativeKwh.toFixed(3)}
              </span>
              <span className="text-xs font-semibold text-slate-600">kWh</span>
            </div>
          </div>
        </div>
      </div>

      {/* DISPLAY 2: Today's Estimated Cost, Billing-Cycle Amount & Tariff Status */}
      <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <IndianRupee className="h-4 w-4 text-emerald-600" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Display 2 · Real-Time Cost &amp; Tariff
            </span>
          </div>
          <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800">
            Estimate Only · Not Official Bill
          </span>
        </div>

        {/* Main Today Cost Digital Well */}
        <div className="my-2.5 flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-slate-200 bg-slate-900 px-3.5 py-2.5 text-white">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-300">
              Today&apos;s Estimated Energy Cost
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-lg font-semibold text-emerald-400">₹</span>
              <span
                data-testid="display-today-cost"
                className="meter-digits text-3xl font-bold text-white sm:text-4xl"
              >
                {todayCostInr.toFixed(2)}
              </span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-slate-300">
              Marginal rate:{' '}
              <span className="meter-digits font-semibold text-emerald-300">
                ₹{bill.marginalRatePerUnitInr.toFixed(2)}/u
              </span>
            </div>
            {Math.abs(repricingDeltaInr) >= 0.01 ? (
              <div className="meter-digits text-[11px] font-medium text-amber-300">
                Usage ₹{todayPureUsageCostInr.toFixed(2)} + Tier Reprice ₹
                {repricingDeltaInr.toFixed(2)}
              </div>
            ) : (
              <div className="text-[11px] text-slate-400">
                Incl. ₹0.06/u Electricity Duty
              </div>
            )}
          </div>
        </div>

        {/* Secondary Readouts: Billing-Cycle Estimate + Pay Action & Applicable Tariff Status */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span>Est. Billing-Cycle Total</span>
              {bill.gruhaJyothiApplied && (
                <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                  Gruha Jyothi
                </span>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1.5">
              <div>
                <span
                  data-testid="display-cycle-bill"
                  className="meter-digits text-lg font-bold text-slate-900 sm:text-xl"
                >
                  ₹{bill.totalPayableInr.toFixed(2)}
                </span>
                <span className="meter-digits ml-1.5 text-[11px] font-semibold text-slate-500">
                  ({bill.units.toFixed(2)} u)
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenPaymentModal}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-[10px] font-bold text-white transition hover:bg-emerald-700"
                title="Pay by Unique Device ID (UPI / Bharat Connect QR)"
              >
                <QrCode className="h-3 w-3" />
                <span>{dueCycleInr >= 0.01 ? `Pay (₹${dueCycleInr.toFixed(0)})` : 'Nothing due'}</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenTariffPanel}
            className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 text-left transition hover:border-emerald-300 hover:bg-emerald-50/40"
            title="Click to inspect official tariff schedule and verification status"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span>Applicable Tariff</span>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${statusBadgeClass}`}
              >
                {tariffStatus === 'verified_live' ? (
                  <CheckCircle2 className="h-2.5 w-2.5" />
                ) : (
                  <ShieldAlert className="h-2.5 w-2.5" />
                )}
                {tariffStatus === 'verified_live'
                  ? 'Live Verified'
                  : tariffStatus === 'offline_cached'
                    ? 'Cached Official'
                    : tariffStatus === 'manual_override'
                      ? 'Manual'
                      : 'Illustrative'}
              </span>
            </div>
            <div className="mt-0.5 truncate text-xs font-bold text-slate-900 sm:text-sm">
              {bill.tierId} · {financialYear}
            </div>
            <div className="truncate text-[10px] text-slate-500">
              {tariffStatusLabel} · v{datasetVersion}
            </div>
          </button>
        </div>
      </div>
    </section>
  );
}
