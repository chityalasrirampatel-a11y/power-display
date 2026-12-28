const BANDS = [
  { from: 0, to: 100, label: '0 to 100', color: 'bg-emerald-300' },
  { from: 100, to: 200, label: '101 to 200', color: 'bg-amber-300' },
  { from: 200, to: 400, label: 'Above 200', color: 'bg-orange-400' },
];

/** Shows how close this month's units are to 100 and 200, where every unit gets a new price. */
export function SlabBar({ unitsUsed }: { unitsUsed: number }) {
  const index = unitsUsed <= 100 ? 0 : unitsUsed <= 200 ? 1 : 2;
  const band = BANDS[index];
  const within = Math.min(1, (unitsUsed - band.from) / (band.to - band.from));
  const position = ((index + within) / BANDS.length) * 100;
  const left = (band.to - unitsUsed).toLocaleString('en-IN', { maximumFractionDigits: 1 });

  return (
    <div className="mt-8">
      <h2 className="text-xl font-bold text-pine-900">Your price band</h2>
      <p className="mt-1 text-slate-700">
        {index < 2
          ? `${left} more units and you pass ${band.to}. Then every unit this month costs more.`
          : 'You are in the highest price band. Using less each day slows the bill down.'}
      </p>
      <div className="relative mt-5" aria-hidden="true">
        <div className="flex gap-1">
          {BANDS.map((b, i) => (
            <div key={b.label} className="flex-1">
              <div className={`h-3.5 rounded-sm ${b.color} ${i === index ? '' : 'opacity-40'}`} />
              <div className="mt-1.5 text-slate-700">{b.label}</div>
            </div>
          ))}
        </div>
        <div
          className="absolute -top-1.5 h-6.5 w-1.5 -translate-x-1/2 rounded-full bg-pine-950 ring-2 ring-white"
          style={{ left: `${position}%` }}
        />
      </div>
    </div>
  );
}
