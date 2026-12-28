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
  const formatDate = (dateIst: string) =>
    new Date(`${dateIst}T00:00:00Z`).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });

  const panels: Array<{ id: DrawerTab; label: string; detail: string; icon: typeof Bell }> = [
    { id: 'billing', label: 'Bill history', detail: 'Charges and past days', icon: ReceiptIndianRupee },
    { id: 'analytics', label: 'Charts', detail: 'Hours, days and appliances', icon: BarChart3 },
    { id: 'tariff', label: 'Rates', detail: 'What each unit costs', icon: FileText },
    {
      id: 'budgets',
      label: 'Budget',
      detail:
        alerts.length === 0
          ? 'Limits and warnings'
          : `${alerts.length} ${alerts.length === 1 ? 'warning' : 'warnings'}`,
      icon: Bell,
    },
    { id: 'reports', label: 'Download', detail: 'PDF and spreadsheet', icon: FileDown },
    { id: 'iot', label: 'Real meter', detail: 'Test a meter reading', icon: Cpu },
  ];

  const figures = [
    ['Billing month', `${formatDate(cycleStartDateIst)} to ${formatDate(cycleEndDateIst)}`],
    ['Units this month', bill.units.toFixed(2)],
    ['Days left', String(remainingDays)],
    [
      'Expected final bill',
      `₹${projectedBill.totalPayableInr.toFixed(2)} for ${projectedUnits.toFixed(0)} units`,
    ],
  ];

  return (
    <section aria-label="This month" className="space-y-6">
      <div className="rounded-2xl border border-pine-900/15 bg-white p-5 sm:p-6">
        <h2 className="text-xl font-bold text-pine-900">This month</h2>
        <dl className="mt-3 grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
          {figures.map(([label, value]) => (
            <div key={label}>
              <dt className="text-slate-600">{label}</dt>
              <dd className="text-lg font-bold text-pine-900 tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {alerts.length > 0 && (
          <button
            type="button"
            onClick={() => onOpenDrawer('budgets')}
            className={`mt-5 flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-left font-medium ${
              alerts.some((a) => a.severity === 'red')
                ? 'bg-red-100 text-red-950'
                : 'bg-amber-100 text-amber-950'
            }`}
          >
            <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
            {alerts[0].title}
          </button>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {panels.map(({ id, label, detail, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-expanded={activeDrawer === id}
            onClick={() => onOpenDrawer(id)}
            className="flex cursor-pointer items-center gap-4 rounded-2xl border border-pine-900/15 bg-white p-4 text-left hover:border-pine-900/50"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-pine-900 text-lcd">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-lg font-bold text-pine-900">{label}</span>
              <span className="text-slate-600">{detail}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
