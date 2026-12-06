import {
  AlertTriangle,
  BarChart3,
  Bell,
  Cpu,
  FileDown,
  FileText,
  ReceiptIndianRupee,
} from 'lucide-react';
import type { BudgetAlert } from '../types/meter';
import type { BillCalculationResult } from '../types/tariff';

export type DrawerTab =
  | 'billing'
  | 'analytics'
  | 'tariff'
  | 'budgets'
  | 'reports'
  | 'iot';

interface BillingSummaryBarProps {
  bill: BillCalculationResult;
  projectedBill: BillCalculationResult;
  projectedUnits: number;
  cycleStartDateIst: string;
  cycleEndDateIst: string;
  remainingDays: number;
  alerts: BudgetAlert[];
  activeDrawer: DrawerTab | null;
  onOpenDrawer: (tab: DrawerTab) => void;
}

export function BillingSummaryBar({
  bill,
  projectedBill,
  projectedUnits,
  cycleStartDateIst,
  cycleEndDateIst,
  remainingDays,
  alerts,
  activeDrawer,
  onOpenDrawer,
}: BillingSummaryBarProps) {
  const otherCharges =
    bill.fsaChargesInr + bill.greenTariffChargesInr + bill.trueUpChargesInr;
  const thresholdProgressPct =
    bill.nextThresholdUnits && bill.nextThresholdUnits > 0
      ? Math.min(100, (bill.units / bill.nextThresholdUnits) * 100)
      : 100;

  const hasRedAlert = alerts.some((a) => a.severity === 'red');
  const hasAmberAlert = alerts.some((a) => a.severity === 'amber');

  const navButtons: Array<{
    id: DrawerTab;
    label: string;
    icon: typeof ReceiptIndianRupee;
    badge?: string;
    badgeColor?: string;
  }> = [
    { id: 'billing', label: 'Bill & Archive', icon: ReceiptIndianRupee },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'tariff', label: 'Tariff Details', icon: FileText },
    {
      id: 'budgets',
      label: 'Budgets & Alerts',
      icon: Bell,
      badge: alerts.length > 0 ? String(alerts.length) : undefined,
      badgeColor: hasRedAlert
        ? 'bg-rose-600 text-white'
        : hasAmberAlert
          ? 'bg-amber-500 text-white'
          : undefined,
    },
    { id: 'reports', label: 'Export', icon: FileDown },
    { id: 'iot', label: 'IoT Ready', icon: Cpu },
  ];

  return (
    <footer className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-xs">
      <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between">
        {/* Billing-Cycle Totals */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Cycle ({cycleStartDateIst} → {cycleEndDateIst})
            </span>
            <div className="flex items-center gap-2">
              <span className="meter-digits font-bold text-slate-900">
                {bill.units.toFixed(2)} kWh
              </span>
              <span className="text-slate-400">·</span>
              <span className="font-semibold text-emerald-700">{remainingDays}d left</span>
            </div>
          </div>

          <div className="hidden h-7 w-px bg-slate-200 sm:block" />

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
            <span>
              Energy: <strong className="meter-digits text-slate-900">₹{bill.energyChargesInr.toFixed(2)}</strong>
            </span>
            <span>
              Fixed: <strong className="meter-digits text-slate-900">₹{bill.fixedChargesInr.toFixed(2)}</strong>
            </span>
            <span>
              Cust: <strong className="meter-digits text-slate-900">₹{bill.customerChargesInr.toFixed(0)}</strong>
            </span>
            <span>
              Duty: <strong className="meter-digits text-slate-900">₹{bill.electricityDutyInr.toFixed(2)}</strong>
            </span>
            {otherCharges > 0 && (
              <span>
                Other: <strong className="meter-digits text-slate-900">₹{otherCharges.toFixed(2)}</strong>
              </span>
            )}
            {bill.gruhaJyothiApplied && (
              <span className="font-semibold text-emerald-700">
                Subsidy: -₹{bill.subsidyAmountInr.toFixed(2)}
              </span>
            )}
          </div>

          <div className="hidden h-7 w-px bg-slate-200 sm:block" />

          <div>
            <div className="text-[11px] font-semibold text-slate-500">Projected Final Bill</div>
            <div className="flex items-center gap-1.5">
              <span className="meter-digits font-bold text-slate-900">
                ₹{projectedBill.totalPayableInr.toFixed(2)}
              </span>
              <span className="meter-digits text-[11px] text-slate-500">
                (~{projectedUnits.toFixed(0)} u)
              </span>
            </div>
          </div>

          {bill.nextThresholdUnits !== null && bill.unitsToNextThreshold !== null && (
            <div className="hidden min-w-[155px] 2xl:block">
              <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500">
                <span>Next slab ({bill.nextThresholdUnits} u)</span>
                <span className="meter-digits text-amber-700">
                  {bill.unitsToNextThreshold.toFixed(1)} u left
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className={`h-full rounded-full transition-all ${
                    thresholdProgressPct >= 85 ? 'bg-amber-500' : 'bg-emerald-600'
                  }`}
                  style={{ width: `${thresholdProgressPct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* In-Place Expandable Panel Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          {alerts.length > 0 && (
            <button
              type="button"
              onClick={() => onOpenDrawer('budgets')}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                hasRedAlert
                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
              title={alerts[0].detail}
            >
              <AlertTriangle className="h-3 w-3" />
              <span className="max-w-[140px] truncate">{alerts[0].title}</span>
            </button>
          )}

          {navButtons.map((btn) => {
            const Icon = btn.icon;
            const isOpen = activeDrawer === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => onOpenDrawer(btn.id)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                  isOpen
                    ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/50 hover:text-emerald-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{btn.label}</span>
                {btn.badge && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                      isOpen ? 'bg-white text-emerald-700' : btn.badgeColor
                    }`}
                  >
                    {btn.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </footer>
  );
}
