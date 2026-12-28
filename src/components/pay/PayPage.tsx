import { useEffect, useState } from 'react';
import { ArrowLeft, Search } from 'lucide-react';
import { SAMPLE_HOMES } from '../../data/sampleHomes';
import { fetchMeter, meterBillHash } from '../../engines/meterBill';
import { normalizeMeterId, type MeterLookupResponse } from '../../engines/meterLookup';
import { BillView } from './BillView';
import { MeterDrawing } from './MeterDrawing';

const ERROR_TEXT = {
  invalid_number:
    'That does not look like a meter number. It has letters, numbers and dashes, like PWR-HYD-1002.',
  not_found: 'No meter has this number. Check the label on your meter and type it again.',
  unavailable: 'The bill could not be loaded. Check your internet connection and try again.',
} as const;

/** `meterId` comes from the address bar, so a meter's QR code or a shared link opens its bill. */
export function PayPage({ meterId }: { meterId: string | null }) {
  const [typed, setTyped] = useState(meterId ?? '');
  const [typedError, setTypedError] = useState<string | null>(null);
  const [result, setResult] = useState<{ id: string; response: MeterLookupResponse } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setTypedError(null);
    setResult(null);
    if (!meterId) return;
    setTyped(meterId);
    window.scrollTo(0, 0);
    const controller = new AbortController();
    fetchMeter(meterId, controller.signal)
      .then((response) => setResult({ id: meterId, response }))
      .catch(() => {
        // The person moved on to another number.
      });
    return () => controller.abort();
  }, [meterId, attempt]);

  const response = meterId && result?.id === meterId ? result.response : null;

  if (response?.ok) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-6 sm:py-10">
        <a
          href="#pay"
          className="mb-5 inline-flex items-center gap-1.5 py-1 font-semibold text-emerald-800 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Check another meter
        </a>
        <BillView key={response.meter.meterId} meter={response.meter} source={response.source} />
      </main>
    );
  }

  const loading = meterId !== null && response === null;
  const error = typedError ?? (response ? ERROR_TEXT[response.error] : null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeMeterId(typed);
    if (!clean) {
      setTypedError(ERROR_TEXT.invalid_number);
    } else if (clean === meterId) {
      setAttempt((n) => n + 1);
    } else {
      window.location.hash = meterBillHash(clean);
    }
  };

  return (
    <main>
      <section className="bg-pine-900 text-white">
        <div className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-10 sm:py-16 md:grid-cols-[1.2fr_1fr]">
          <div>
            <h1 className="text-4xl leading-[1.05] font-bold text-balance sm:text-6xl">
              Your meter number opens your bill
            </h1>
            <p className="mt-4 max-w-md text-lg text-emerald-50/85">
              Every smart meter has its own number. Type yours to see this month&apos;s units and
              cost, then pay.
            </p>

            <form onSubmit={submit} className="mt-7 max-w-md" noValidate>
              <label htmlFor="meter-number" className="font-semibold">
                Meter number
              </label>
              <input
                id="meter-number"
                value={typed}
                onChange={(e) => {
                  setTyped(e.target.value);
                  setTypedError(null);
                }}
                placeholder="PWR-HYD-1002"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={30}
                aria-invalid={error !== null}
                aria-describedby={error ? 'meter-number-error' : undefined}
                className="meter-digits mt-1.5 block w-full rounded-lg border-4 border-pine-950 bg-lcd px-4 py-3 text-2xl font-bold text-pine-950 uppercase placeholder:text-pine-950/35 focus:outline-3 focus:outline-offset-2 focus:outline-white"
              />
              {error && (
                <p id="meter-number-error" role="alert" className="mt-2 font-medium text-amber-200">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={loading}
                className="mt-3 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-white px-6 py-3.5 text-lg font-bold text-pine-900 hover:bg-emerald-50 disabled:cursor-wait disabled:opacity-70 sm:w-auto"
              >
                <Search className="h-5 w-5" aria-hidden="true" />
                {loading ? 'Finding your bill' : 'Show my bill'}
              </button>
            </form>
          </div>
          <MeterDrawing number={typed} />
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-10 sm:py-14">
        <h2 className="text-2xl font-bold text-pine-900 sm:text-3xl">Ten homes, ten numbers</h2>
        <p className="mt-2 max-w-2xl text-lg text-slate-700">
          These are sample homes. Open any one: each number shows only that home&apos;s bill.
        </p>
        <ul className="mt-6 grid gap-x-10 sm:grid-cols-2">
          {SAMPLE_HOMES.map((home) => (
            <li key={home.meterId} className="border-b border-pine-900/15">
              <a
                href={meterBillHash(home.meterId)}
                className="group flex items-center justify-between gap-3 py-3.5"
              >
                <span>
                  <span className="meter-digits block text-lg font-bold text-pine-900 group-hover:underline">
                    {home.meterId}
                  </span>
                  <span className="text-slate-600">{home.area}</span>
                </span>
                <span className="font-semibold text-emerald-800">Open bill</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
