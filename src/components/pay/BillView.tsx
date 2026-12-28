import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type { MeterSource, PublicMeter } from '../../engines/meterLookup';
import { calculateMeterBill, meterBillUrl } from '../../engines/meterBill';
import { SlabBar } from './SlabBar';

const inr = (value: number) =>
  `₹${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const units = (value: number) => value.toLocaleString('en-IN', { maximumFractionDigits: 2 });

const formatDate = (dateIst: string) =>
  new Date(`${dateIst}T00:00:00Z`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

const formatTime = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  });

export function BillView({ meter, source }: { meter: PublicMeter; source: MeterSource }) {
  const { bill, dueInr } = calculateMeterBill(meter);
  const waiting = source === 'live' && meter.lastReadingAt === null;

  const rows: Array<[string, number]> = [
    ...bill.slabBreakdown
      .filter((slab) => slab.units > 0)
      .map((slab): [string, number] => [
        `${units(slab.units)} units at ${inr(slab.ratePerUnit)}`,
        slab.amountInr,
      ]),
    [`Fixed charge for ${meter.sanctionedLoadKw} kW`, bill.fixedChargesInr],
    ['Customer charge', bill.customerChargesInr],
    ['Electricity duty', bill.electricityDutyInr],
    ['Fuel adjustment', bill.fsaChargesInr],
  ].filter((row): row is [string, number] => (row[1] as number) > 0);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1.5fr_1fr]">
      <article className="rounded-2xl border border-pine-900/15 bg-white p-5 sm:p-8">
        <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div>
            <h1 className="meter-digits text-2xl font-bold text-pine-900 sm:text-3xl">
              {meter.meterId}
            </h1>
            <p className="mt-1 text-lg text-slate-700">
              {meter.maskedName}, {meter.area}
            </p>
          </div>
          <p className="text-slate-600 sm:text-right">
            <span className="block">Billing month</span>
            <span className="font-semibold text-pine-900">
              {formatDate(meter.cycleStartIst)} to {formatDate(meter.cycleEndIst)}
            </span>
          </p>
        </header>

        {source === 'sample' && (
          <p className="mt-4 rounded-lg bg-amber-100 px-3.5 py-2.5 font-medium text-amber-950">
            Sample home. This is not a real person&apos;s bill.
          </p>
        )}

        {waiting ? (
          <p className="mt-8 text-lg text-slate-700">
            This meter is registered but has not sent a reading yet. The bill appears here after the
            first one.
          </p>
        ) : (
          <>
            <dl className="mt-7 flex flex-wrap items-end justify-between gap-6">
              <div>
                <dt className="text-lg text-slate-700">To pay so far</dt>
                <dd className="text-5xl font-bold text-pine-900 tabular-nums sm:text-6xl">
                  {inr(dueInr)}
                </dd>
              </div>
              <div className="rounded-lg border-4 border-pine-950 bg-lcd px-4 py-2 text-pine-950">
                <dt className="font-semibold">Units this month</dt>
                <dd className="meter-digits text-3xl font-bold">{units(meter.unitsThisCycle)}</dd>
              </div>
            </dl>

            <SlabBar unitsUsed={meter.unitsThisCycle} />

            <h2 className="mt-8 text-xl font-bold text-pine-900">How this adds up</h2>
            <table className="mt-2 w-full text-left text-[17px]">
              <tbody>
                {rows.map(([label, amount]) => (
                  <tr key={label} className="border-b border-pine-900/10">
                    <th scope="row" className="py-2.5 pr-4 font-normal text-slate-700">
                      {label}
                    </th>
                    <td className="py-2.5 text-right font-semibold tabular-nums">{inr(amount)}</td>
                  </tr>
                ))}
                {meter.paidInr > 0 && (
                  <tr className="border-b border-pine-900/10">
                    <th scope="row" className="py-2.5 pr-4 font-normal text-slate-700">
                      Already paid
                    </th>
                    <td className="py-2.5 text-right font-semibold tabular-nums">
                      −{inr(meter.paidInr)}
                    </td>
                  </tr>
                )}
                <tr>
                  <th scope="row" className="py-3 pr-4 font-bold">
                    To pay so far
                  </th>
                  <td className="py-3 text-right text-xl font-bold tabular-nums">{inr(dueInr)}</td>
                </tr>
              </tbody>
            </table>
            <p className="mt-3 text-slate-600">
              This is an estimate from TGSPDCL home rates for 2026-27, not an official bill. It grows
              as more units are used.
              {meter.lastReadingAt && ` Last reading: ${formatTime(meter.lastReadingAt)}.`}
            </p>
          </>
        )}
      </article>

      <PayPanel meterId={meter.meterId} dueInr={waiting ? 0 : dueInr} />
    </div>
  );
}

function PayPanel({ meterId, dueInr }: { meterId: string; dueInr: number }) {
  const [qrSvg, setQrSvg] = useState('');
  const [step, setStep] = useState<'start' | 'confirm' | 'done'>('start');
  const [receiptInr, setReceiptInr] = useState(0);

  useEffect(() => {
    let current = true;
    QRCode.toString(meterBillUrl(meterId, window.location.origin), {
      type: 'svg',
      margin: 2,
      color: { dark: '#0A1F18', light: '#FFFFFF' },
    }).then(
      (svg) => current && setQrSvg(svg),
      () => current && setQrSvg('')
    );
    return () => {
      current = false;
    };
  }, [meterId]);

  return (
    <aside className="space-y-6">
      {dueInr > 0 && (
        <section className="rounded-2xl bg-pine-900 p-5 text-white sm:p-6" aria-live="polite">
          {step === 'start' && (
            <>
              <h2 className="text-2xl font-bold">Pay this bill</h2>
              <p className="mt-1.5 text-emerald-50/85">
                Payments are in demo mode. You can try the steps, and no money moves.
              </p>
              <button
                type="button"
                onClick={() => setStep('confirm')}
                className="mt-4 w-full cursor-pointer rounded-lg bg-white px-4 py-3.5 text-lg font-bold text-pine-900 hover:bg-emerald-50"
              >
                Pay {inr(dueInr)}
              </button>
            </>
          )}
          {step === 'confirm' && (
            <>
              <h2 className="text-2xl font-bold">Check before you pay</h2>
              <dl className="mt-3 space-y-1.5 text-lg">
                <div className="flex justify-between gap-3">
                  <dt>Meter</dt>
                  <dd className="meter-digits font-bold">{meterId}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>Amount</dt>
                  <dd className="font-bold tabular-nums">{inr(dueInr)}</dd>
                </div>
              </dl>
              <button
                type="button"
                onClick={() => {
                  setReceiptInr(dueInr);
                  setStep('done');
                }}
                className="mt-4 w-full cursor-pointer rounded-lg bg-white px-4 py-3.5 text-lg font-bold text-pine-900 hover:bg-emerald-50"
              >
                Make demo payment
              </button>
              <button
                type="button"
                onClick={() => setStep('start')}
                className="mt-2 w-full cursor-pointer rounded-lg px-4 py-2.5 font-semibold hover:bg-white/10"
              >
                Go back
              </button>
            </>
          )}
          {step === 'done' && (
            <>
              <h2 className="text-2xl font-bold">Demo payment complete</h2>
              <p className="mt-1.5 text-lg">
                {inr(receiptInr)} for <span className="meter-digits font-bold">{meterId}</span>
              </p>
              <p className="mt-2 text-emerald-50/85">
                No money moved, so the bill still shows as unpaid.
              </p>
              <button
                type="button"
                onClick={() => setStep('start')}
                className="mt-4 w-full cursor-pointer rounded-lg border-2 border-white/60 px-4 py-2.5 font-semibold hover:bg-white/10"
              >
                Done
              </button>
            </>
          )}
        </section>
      )}

      <section className="rounded-2xl border border-pine-900/15 bg-white p-5 sm:p-6">
        <h2 className="text-xl font-bold text-pine-900">This meter&apos;s QR code</h2>
        <p className="mt-1 text-slate-700">
          Scan it with a phone camera to open this bill. The meter can show the same code on its
          screen.
        </p>
        <div
          role="img"
          aria-label={`QR code that opens the bill for ${meterId}`}
          className="mx-auto mt-3 aspect-square w-full max-w-52"
          dangerouslySetInnerHTML={{ __html: qrSvg }}
        />
      </section>
    </aside>
  );
}
