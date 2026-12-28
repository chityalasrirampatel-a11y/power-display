import { useEffect, useState } from 'react';
import {
  fetchLiveMeter,
  isLive,
  type LiveMeter,
  type LiveMeterResponse,
} from '../../engines/liveMeter';
import { calculateMeterBill, meterBillHash, meterBillingOptions } from '../../engines/meterBill';
import { normalizeMeterId } from '../../engines/meterLookup';
import { OFFICIAL_TGSPDCL_DATASET, calculateTodayEnergyCostDelta } from '../../engines/tariffEngine';
import { SlabBar } from '../pay/SlabBar';

const STORAGE_KEY = 'sem_real_meter_v1';
const REFRESH_MS = 10_000;

const ERROR_TEXT = {
  invalid_number:
    'That does not look like a meter number. It has letters, numbers and dashes, like PWR-HYD-1001.',
  wrong_key: 'This meter number and view key do not match. Check both and try again.',
  no_database: 'Real meters cannot connect yet, because the online database is not set up.',
  unavailable: 'The meter could not be loaded. Check your internet connection.',
} as const;

interface Login {
  meterId: string;
  viewKey: string;
}

function loadLogin(): Login | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null') as Login | null;
    return saved?.meterId && saved.viewKey ? saved : null;
  } catch {
    return null;
  }
}

function saveLogin(login: Login | null) {
  try {
    if (login) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(login));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Private browsing: the page still works, but asks again next time.
  }
}

const number = (value: number, digits: number) =>
  value.toLocaleString('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits });

const formatTime = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    timeZone: 'Asia/Kolkata',
  });

export function RealMeterPage() {
  const [login, setLogin] = useState(loadLogin);
  const [meter, setMeter] = useState<LiveMeter | null>(null);
  const [error, setError] = useState<keyof typeof ERROR_TEXT | null>(null);
  const [nowMs, setNowMs] = useState(Date.now);

  useEffect(() => {
    if (!login) return;
    const controller = new AbortController();
    const refresh = async () => {
      setNowMs(Date.now());
      // A hidden tab asks for nothing, which lets the free database go to sleep.
      if (document.hidden) return;
      let response: LiveMeterResponse;
      try {
        response = await fetchLiveMeter(login.meterId, login.viewKey, controller.signal);
      } catch {
        return;
      }
      if (controller.signal.aborted) return;
      if (response.ok) {
        saveLogin(login);
        setMeter(response.meter);
        setError(null);
      } else {
        setError(response.error);
        // Keep the last reading on a network problem, but not when the key is refused.
        if (response.error !== 'unavailable') {
          setMeter(null);
          setLogin(null);
        }
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [login]);

  if (login && meter) {
    return (
      <LiveView
        meter={meter}
        live={isLive(meter, nowMs)}
        problem={error ? ERROR_TEXT[error] : null}
        onDisconnect={() => {
          saveLogin(null);
          setLogin(null);
          setMeter(null);
          setError(null);
        }}
      />
    );
  }

  return (
    <ConnectForm
      initialNumber={login?.meterId ?? ''}
      error={error ? ERROR_TEXT[error] : null}
      loading={login !== null && error === null}
      onConnect={(typedNumber, viewKey) => {
        const meterId = normalizeMeterId(typedNumber);
        if (!meterId) {
          setError('invalid_number');
          return;
        }
        setError(null);
        setLogin({ meterId, viewKey: viewKey.trim() });
      }}
    />
  );
}

function ConnectForm({
  initialNumber,
  error,
  loading,
  onConnect,
}: {
  initialNumber: string;
  error: string | null;
  loading: boolean;
  onConnect: (typedNumber: string, viewKey: string) => void;
}) {
  const [typed, setTyped] = useState(initialNumber);
  const [viewKey, setViewKey] = useState('');
  const field =
    'meter-digits mt-1.5 block w-full rounded-lg border-2 border-pine-900/30 bg-white px-4 py-3 text-lg text-pine-950 focus:border-emerald-600 focus:outline-none';

  return (
    <main>
      <header className="bg-pine-900 text-white">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
          <h1 className="text-4xl leading-[1.05] font-bold text-balance sm:text-5xl">
            See your real meter live
          </h1>
          <p className="mt-3 max-w-xl text-lg text-emerald-50/85">
            This page shows readings sent by a real ESP32 meter. The view key keeps your daily use
            private, because the meter number alone is easy to guess.
          </p>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
        <form
          className="max-w-xl space-y-4 rounded-2xl border border-pine-900/15 bg-white p-5 sm:p-6"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            onConnect(typed, viewKey);
          }}
        >
          <label className="block font-semibold text-pine-900">
            Meter number
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="PWR-HYD-1001"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={30}
              className={`${field} uppercase placeholder:text-pine-950/35`}
            />
          </label>
          <label className="block font-semibold text-pine-900">
            View key
            <input
              type="password"
              value={viewKey}
              onChange={(e) => setViewKey(e.target.value)}
              autoComplete="off"
              className={field}
            />
          </label>
          {error && (
            <p role="alert" className="font-medium text-red-800">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full cursor-pointer rounded-lg bg-pine-900 px-6 py-3.5 text-lg font-bold text-white hover:bg-pine-950 disabled:cursor-wait disabled:opacity-70"
          >
            {loading ? 'Connecting' : 'Connect'}
          </button>
        </form>
        <p className="mt-6 text-slate-700">
          No real meter yet? Try the{' '}
          <a href="#demo" className="font-semibold text-emerald-800 underline">
            simulated one
          </a>
          .
        </p>
      </div>
    </main>
  );
}

function LiveView({
  meter,
  live,
  problem,
  onDisconnect,
}: {
  meter: LiveMeter;
  live: boolean;
  problem: string | null;
  onDisconnect: () => void;
}) {
  const { bill, dueInr } = calculateMeterBill(meter);
  const today = calculateTodayEnergyCostDelta(
    meter.unitsThisCycle,
    meter.unitsToday,
    OFFICIAL_TGSPDCL_DATASET,
    meterBillingOptions(meter.sanctionedLoadKw)
  );
  const { latest } = meter;

  const readings: Array<[string, string]> = latest
    ? [
        ['Units today', number(meter.unitsToday, 3)],
        ['Units this month', number(meter.unitsThisCycle, 3)],
        ['Meter reading', `${number(latest.meterReadingKwh, 3)} kWh`],
        ['Price of the next unit', `₹${number(bill.marginalRatePerUnitInr, 2)}`],
        ...(live
          ? ([
              ['Voltage', `${number(latest.volts, 1)} V`],
              ['Current', `${number(latest.amps, 2)} A`],
              ['Power factor', number(latest.powerFactor, 2)],
            ] as Array<[string, string]>)
          : []),
      ]
    : [];

  return (
    <main>
      <header className="bg-pine-900 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 sm:py-12">
          <div>
            <h1 className="meter-digits text-3xl font-bold sm:text-5xl">
              {meter.meterId}
            </h1>
            <p role="status" className="mt-3 flex items-center gap-2 text-lg text-emerald-50/85">
              <span
                aria-hidden="true"
                className={`h-3 w-3 rounded-full ${live ? 'animate-meter-pulse bg-emerald-400' : 'bg-amber-400'}`}
              />
              {!latest
                ? 'Waiting for the first reading'
                : live
                  ? `Live. Last reading ${formatTime(latest.at)}`
                  : `Offline since ${formatTime(latest.at)}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onDisconnect}
            className="cursor-pointer rounded-lg border border-white/35 px-4 py-2.5 font-semibold hover:bg-white/10"
          >
            Disconnect
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-6 sm:py-10">

        {problem && (
          <p role="alert" className="mb-6 rounded-lg bg-amber-100 px-3.5 py-2.5 font-medium text-amber-950">
            {problem} Showing the last reading received.
          </p>
        )}

        {!latest ? (
          <p className="text-lg text-slate-700">
            The meter is registered. Its units and cost appear here after the ESP32 sends its first
            reading.
          </p>
        ) : (
          <>
            <dl className="grid gap-4 md:grid-cols-3">
              <div className="rounded-2xl border-8 border-pine-950 bg-lcd px-4 py-3 text-pine-950">
                <dt className="text-lg font-semibold">Power now</dt>
                <dd className="meter-digits text-4xl font-bold">
                  {live ? `${number(latest.watts, 0)} W` : 'No data'}
                </dd>
              </div>
              <div className="rounded-2xl border border-pine-900/15 bg-white px-5 py-4 text-pine-900">
                <dt className="text-lg font-semibold">Cost today</dt>
                <dd className="text-4xl font-bold tabular-nums">
                  ₹{number(today.todayTotalEnergyCostInr, 2)}
                </dd>
              </div>
              <div className="rounded-2xl border border-pine-900/15 bg-white px-5 py-4 text-pine-900">
                <dt className="text-lg font-semibold">Bill so far this month</dt>
                <dd className="text-4xl font-bold tabular-nums">₹{number(bill.totalPayableInr, 2)}</dd>
              </div>
            </dl>

            <div className="mt-6 grid items-start gap-6 md:grid-cols-2">
              <dl className="rounded-2xl border border-pine-900/15 bg-white p-5 text-lg sm:px-6">
                {readings.map(([label, value]) => (
                  <div
                    key={label}
                    className="flex justify-between gap-4 border-b border-pine-900/10 py-2.5 last:border-b-0"
                  >
                    <dt className="text-slate-700">{label}</dt>
                    <dd className="meter-digits font-bold text-pine-900">{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="rounded-2xl border border-pine-900/15 bg-white p-5 *:mt-0 sm:p-6">
                <SlabBar unitsUsed={meter.unitsThisCycle} />
              </div>
            </div>

            <a
              href={meterBillHash(meter.meterId)}
              className="mt-8 inline-block rounded-lg bg-pine-900 px-6 py-3.5 text-lg font-bold text-white hover:bg-pine-950"
            >
              {dueInr > 0 ? `Open the bill, ₹${number(dueInr, 2)} to pay` : 'Open the bill'}
            </a>
            <p className="mt-4 text-slate-600">
              An estimate from TGSPDCL home rates for 2026-27, not an official bill. It includes the
              monthly fixed and customer charges.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
