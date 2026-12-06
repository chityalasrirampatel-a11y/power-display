import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import type { BudgetAlert, SimulationSettings } from '../../types/meter';
import type { BillCalculationResult } from '../../types/tariff';

interface BudgetsTabProps {
  todayKwh: number;
  todayCostInr: number;
  bill: BillCalculationResult;
  projectedBill: BillCalculationResult;
  settings: SimulationSettings;
  alerts: BudgetAlert[];
  onUpdateSettings: (updater: (prev: SimulationSettings) => SimulationSettings) => void;
}

export function BudgetsTab({
  todayKwh,
  todayCostInr,
  bill,
  projectedBill,
  settings,
  alerts,
  onUpdateSettings,
}: BudgetsTabProps) {
  const { budgets } = settings;

  const updateBudget = (patch: Partial<SimulationSettings['budgets']>) => {
    onUpdateSettings((prev) => ({
      ...prev,
      budgets: { ...prev.budgets, ...patch },
    }));
  };

  const cards = [
    {
      title: 'Daily Energy Budget',
      current: todayKwh,
      limit: budgets.dailyKwhLimit,
      unit: 'kWh',
      format: (v: number) => `${v.toFixed(2)} kWh`,
      onChange: (v: number) => updateBudget({ dailyKwhLimit: v }),
    },
    {
      title: 'Daily Spending Budget',
      current: todayCostInr,
      limit: budgets.dailySpendLimitInr,
      unit: 'INR',
      format: (v: number) => `₹${v.toFixed(2)}`,
      onChange: (v: number) => updateBudget({ dailySpendLimitInr: v }),
    },
    {
      title: 'Monthly Cycle Budget',
      current: bill.totalPayableInr,
      limit: budgets.monthlySpendLimitInr,
      unit: 'INR',
      format: (v: number) => `₹${v.toFixed(2)}`,
      onChange: (v: number) => updateBudget({ monthlySpendLimitInr: v }),
    },
  ];

  return (
    <div className="space-y-4 text-xs">
      {/* Editable Budget Progress Cards */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
        {cards.map((c) => {
          const pct = c.limit > 0 ? Math.min(100, (c.current / c.limit) * 100) : 0;
          const rawPct = c.limit > 0 ? (c.current / c.limit) * 100 : 0;
          const barColor =
            rawPct >= 100 ? 'bg-rose-600' : rawPct >= 80 ? 'bg-amber-500' : 'bg-emerald-600';

          return (
            <div key={c.title} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900">{c.title}</h4>
                <span
                  className={`meter-digits rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    rawPct >= 100
                      ? 'bg-rose-100 text-rose-800'
                      : rawPct >= 80
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {rawPct.toFixed(0)}%
                </span>
              </div>

              <div className="mt-2 flex items-baseline justify-between">
                <span className="meter-digits text-lg font-bold text-slate-900">
                  {c.format(c.current)}
                </span>
                <span className="meter-digits text-slate-500">of {c.format(c.limit)}</span>
              </div>

              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${pct}%` }} />
              </div>

              <label className="mt-3 block">
                <span className="text-[11px] font-semibold text-slate-600">
                  Target Limit ({c.unit})
                </span>
                <input
                  type="number"
                  min={1}
                  step="any"
                  value={c.limit}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (Number.isFinite(val) && val > 0) c.onChange(val);
                  }}
                  className="meter-digits mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                />
              </label>
            </div>
          );
        })}
      </div>

      {/* Active Alerts List */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-3 flex items-center justify-between">
          <h4 className="text-sm font-bold text-slate-900">
            Active Alerts &amp; Overrun Monitors ({alerts.length})
          </h4>
          <span className="meter-digits text-[11px] font-semibold text-slate-500">
            Projected final bill: ₹{projectedBill.totalPayableInr.toFixed(2)}
          </span>
        </div>

        {alerts.length === 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>
              All daily units, spend targets, tariff threshold buffers, and load limits are within
              safe bounds (&lt;80%).
            </span>
          </div>
        ) : (
          <div className="space-y-2">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className={`flex items-start justify-between gap-3 rounded-lg border p-3 ${
                  alert.severity === 'red'
                    ? 'border-rose-200 bg-rose-50/70 text-rose-900'
                    : 'border-amber-200 bg-amber-50/70 text-amber-950'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {alert.severity === 'red' ? (
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  )}
                  <div>
                    <div className="font-bold">{alert.title}</div>
                    <div className="mt-0.5 text-[11px] opacity-90">{alert.detail}</div>
                  </div>
                </div>
                <span className="meter-digits shrink-0 rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-bold">
                  {alert.metricTag}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
