import type { HardwareFeedState } from '../types/meter';
import type { BillCalculationResult, TariffSourceStatus } from '../types/tariff';

interface MeterDisplaysProps {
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
}

export function MeterDisplays({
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
}: MeterDisplaysProps) {
  const isHardwareNoStream =
    hardwareFeed.dataSourceMode === 'hardware_live' && !hardwareFeed.lastPacket;
  const loadPct = Math.min(999, (instantLoadW / (Math.max(0.5, sanctionedLoadKw) * 1000)) * 100);
  const overload = instantLoadW > sanctionedLoadKw * 1000;

  const status = isHardwareNoStream
    ? 'Waiting for the meter'
    : isPaused
      ? 'Paused'
      : `${activeAppliancesCount} of ${totalAppliancesCount} appliances on`;

  return (
    <section aria-label="Units and cost" className="grid gap-6 lg:grid-cols-2">
      <div className="rounded-2xl border border-pine-900/15 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 className="text-xl font-bold text-pine-900">Units</h2>
          <p className="text-slate-600">{status}</p>
        </div>
        <div className="mt-3 rounded-xl border-8 border-pine-950 bg-lcd px-4 py-3 text-pine-950">
          <div className="font-semibold">Used today</div>
          <div className="flex items-baseline justify-between gap-3">
            <span
              data-testid="display-today-kwh"
              className="meter-digits text-4xl font-bold sm:text-5xl"
            >
              {todayKwh.toFixed(3)}
            </span>
            <span className="text-lg font-semibold">units</span>
          </div>
        </div>
        <dl className="mt-3 text-lg">
          <div className="flex justify-between gap-3 border-b border-pine-900/10 py-2.5">
            <dt className="text-slate-700">Power now</dt>
            <dd className="text-right font-bold text-pine-900 tabular-nums">
              <span data-testid="display-instant-watts">
                {instantLoadW.toLocaleString('en-IN')} W
              </span>
              <span
                className={`block text-base font-medium ${overload ? 'text-red-700' : 'text-slate-600'}`}
              >
                {overload && 'Over the limit: '}
                {loadPct.toFixed(0)}% of {sanctionedLoadKw} kW
              </span>
            </dd>
          </div>
          <div className="flex justify-between gap-3 pt-2.5">
            <dt className="text-slate-700">Meter reading</dt>
            <dd
              data-testid="display-cumulative-kwh"
              className="font-bold text-pine-900 tabular-nums"
            >
              {cumulativeKwh.toFixed(3)} kWh
            </dd>
          </div>
        </dl>
      </div>

      <div className="flex flex-col rounded-2xl border border-pine-900/15 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 className="text-xl font-bold text-pine-900">Cost</h2>
          <p className="text-slate-600">Estimate, not an official bill</p>
        </div>
        <div className="mt-3">
          <p className="text-slate-700">Today</p>
          <p
            data-testid="display-today-cost"
            className="text-5xl font-bold text-pine-900 tabular-nums sm:text-6xl"
          >
            ₹{todayCostInr.toFixed(2)}
          </p>
          <p className="mt-1 text-slate-600">
            {Math.abs(repricingDeltaInr) >= 0.01
              ? `₹${todayPureUsageCostInr.toFixed(2)} for today's units, plus ₹${repricingDeltaInr.toFixed(2)} for moving to a new price band`
              : `Each unit now costs ₹${bill.marginalRatePerUnitInr.toFixed(2)}`}
          </p>
        </div>
        <dl className="mt-4 text-lg">
          <div className="flex justify-between gap-3 border-y border-pine-900/10 py-2.5">
            <dt className="text-slate-700">This month so far</dt>
            <dd data-testid="display-cycle-bill" className="font-bold text-pine-900 tabular-nums">
              ₹{bill.totalPayableInr.toFixed(2)}
            </dd>
          </div>
        </dl>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-5">
          <button
            type="button"
            onClick={onOpenPaymentModal}
            className="cursor-pointer rounded-lg bg-pine-900 px-5 py-3 text-lg font-bold text-white hover:bg-pine-950"
          >
            {dueCycleInr >= 0.01 ? `Demo payment ₹${dueCycleInr.toFixed(2)}` : 'Nothing to pay'}
          </button>
          <button
            type="button"
            onClick={onOpenTariffPanel}
            title={`${tariffStatusLabel}, version ${datasetVersion}`}
            className="cursor-pointer py-2 font-semibold text-emerald-800 hover:underline"
          >
            {tariffStatus === 'manual_override'
              ? 'Rates you set'
              : tariffStatus === 'illustrative_fallback'
                ? 'Sample rates'
                : `TGSPDCL rates ${financialYear}`}
          </button>
        </div>
      </div>
    </section>
  );
}
