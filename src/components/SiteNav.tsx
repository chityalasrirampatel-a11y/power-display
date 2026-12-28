import { Zap } from 'lucide-react';

export type PageView = 'pay' | 'real_meter' | 'visual_demo' | 'dashboard';

export const PAGE_HASH: Record<PageView, string> = {
  pay: '#pay',
  real_meter: '#meter',
  visual_demo: '#demo',
  dashboard: '#dashboard',
};

const LINKS: Array<{ view: PageView; label: string }> = [
  { view: 'pay', label: 'Pay bill' },
  { view: 'real_meter', label: 'Real meter' },
  { view: 'visual_demo', label: 'Simulator' },
  { view: 'dashboard', label: 'Dashboard' },
];

export function SiteNav({ current }: { current: PageView }) {
  return (
    <nav aria-label="Main" className="h-14 border-b border-pine-900/10 bg-white">
      <div className="mx-auto flex h-full max-w-[1500px] items-center justify-between gap-3 px-3 sm:px-5">
        <a href={PAGE_HASH.pay} className="flex items-center gap-2 text-pine-900">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-pine-900 text-lcd">
            <Zap className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="hidden text-lg font-bold sm:inline">Smart Energy Meter</span>
        </a>
        <div className="flex h-full items-stretch gap-1 sm:gap-3">
          {LINKS.map(({ view, label }) => (
            <a
              key={view}
              href={PAGE_HASH[view]}
              aria-current={current === view ? 'page' : undefined}
              className={`flex items-center border-b-2 px-1.5 text-sm font-semibold whitespace-nowrap sm:px-2 sm:text-[15px] ${
                current === view
                  ? 'border-emerald-600 text-pine-900'
                  : 'border-transparent text-slate-600 hover:text-pine-900'
              }`}
            >
              {label}
            </a>
          ))}
        </div>
      </div>
    </nav>
  );
}
