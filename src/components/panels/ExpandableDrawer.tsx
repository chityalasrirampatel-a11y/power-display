import { useEffect } from 'react';
import {
  BarChart3,
  Bell,
  Cpu,
  FileDown,
  FileText,
  ReceiptIndianRupee,
  X,
} from 'lucide-react';
import type { DrawerTab } from '../BillingSummaryBar';

interface ExpandableDrawerProps {
  activeTab: DrawerTab | null;
  onSelectTab: (tab: DrawerTab) => void;
  onClose: () => void;
  children: React.ReactNode;
}

const TABS: Array<{ id: DrawerTab; label: string; icon: typeof ReceiptIndianRupee }> = [
  { id: 'billing', label: 'Bill history', icon: ReceiptIndianRupee },
  { id: 'analytics', label: 'Charts', icon: BarChart3 },
  { id: 'tariff', label: 'Rates', icon: FileText },
  { id: 'budgets', label: 'Budget', icon: Bell },
  { id: 'reports', label: 'Download', icon: FileDown },
  { id: 'iot', label: 'Real meter', icon: Cpu },
];

export function ExpandableDrawer({
  activeTab,
  onSelectTab,
  onClose,
  children,
}: ExpandableDrawerProps) {
  useEffect(() => {
    if (!activeTab) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTab, onClose]);

  if (!activeTab) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-pine-950/60 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Meter Details Panel"
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col rounded-t-2xl border border-slate-200 bg-canvas sm:rounded-2xl">
        {/* In-Place Tab Header */}
        <div className="flex items-start justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5 sm:rounded-t-2xl">
          <div className="flex flex-wrap items-center gap-1">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[15px] font-semibold transition ${
                    active
                      ? 'bg-pine-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close details panel"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Panel Body */}
        <div className="slim-scroll flex-1 overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}
