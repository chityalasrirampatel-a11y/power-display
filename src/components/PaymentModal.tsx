import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  QrCode,
  ReceiptText,
  Smartphone,
  X,
} from 'lucide-react';
import type {
  PaymentConfig,
  PaymentMethodMode,
  PaymentReceiptRecord,
  PaymentTargetScope,
} from '../types/meter';
import type { BillCalculationResult } from '../types/tariff';
import { buildPaymentQrPayload, isValidUpiVpa } from '../engines/paymentEngine';

interface PaymentModalProps {
  open: boolean;
  todayCostInr: number;
  dueTodayInr: number;
  dueCycleInr: number;
  todayKwh: number;
  bill: BillCalculationResult;
  paymentConfig: PaymentConfig;
  paymentHistory: PaymentReceiptRecord[];
  onClose: () => void;
  onUpdatePaymentConfig: (patch: Partial<PaymentConfig>) => void;
  onRecordPayment: (params: {
    scope: PaymentTargetScope;
    method: PaymentMethodMode;
    amountInr: number;
    unitsKwh: number;
    tierId: string;
  }) => PaymentReceiptRecord | null;
}

export function PaymentModal({
  open,
  todayCostInr,
  dueTodayInr,
  dueCycleInr,
  todayKwh,
  bill,
  paymentConfig,
  paymentHistory,
  onClose,
  onUpdatePaymentConfig,
  onRecordPayment,
}: PaymentModalProps) {
  const [scope, setScope] = useState<PaymentTargetScope>(paymentConfig.defaultScope);
  const [method, setMethod] = useState<PaymentMethodMode>('upi_qr');
  const [qrUrl, setQrUrl] = useState<string>('');
  const [lastReceipt, setLastReceipt] = useState<PaymentReceiptRecord | null>(null);

  const activeAmount = scope === 'cycle' ? dueCycleInr : dueTodayInr;
  const activeGrossAmount = scope === 'cycle' ? bill.totalPayableInr : todayCostInr;
  const activeUnits = scope === 'cycle' ? bill.units : todayKwh;

  const qrInfo = useMemo(
    () =>
      buildPaymentQrPayload({
        amountInr: activeAmount,
        unitsKwh: activeUnits,
        tierId: bill.tierId,
        scope,
        method,
        config: paymentConfig,
      }),
    [activeAmount, activeUnits, bill.tierId, scope, method, paymentConfig]
  );

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    QRCode.toDataURL(qrInfo.payload, {
      width: 220,
      margin: 1,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [open, qrInfo.payload]);

  if (!open) return null;

  const hasValidVpa = isValidUpiVpa(paymentConfig.payeeUpiId);

  const handleConfirmDemoPay = () => {
    if (!qrInfo.payable) return;
    const rec = onRecordPayment({
      scope,
      method,
      amountInr: qrInfo.amountInr,
      unitsKwh: activeUnits,
      tierId: bill.tierId,
    });
    if (rec) setLastReceipt(rec);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-200 bg-[#F8FAFC] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between rounded-t-2xl border-b border-slate-200 bg-white px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h3 id="payment-modal-title" className="text-base font-bold text-slate-900">
                Pay Electricity Amount from Display (UPI / Bharat Connect)
              </h3>
              <p className="text-xs text-slate-500">
                QR code dynamically updates to match the exact ₹ amount shown on your meter display.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
            aria-label="Close payment modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="slim-scroll grid grid-cols-1 gap-4 overflow-y-auto p-5 text-xs md:grid-cols-2">
          {/* Left Column: Live QR Code & Pay Action */}
          <div className="flex flex-col items-center justify-between rounded-xl border border-slate-200 bg-white p-4">
            <div className="w-full space-y-3">
              {/* Scope Selector */}
              <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setScope('cycle');
                    onUpdatePaymentConfig({ defaultScope: 'cycle' });
                  }}
                  className={`cursor-pointer rounded-md px-2 py-1.5 text-xs font-semibold transition ${
                    scope === 'cycle'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Cycle Due (₹{dueCycleInr.toFixed(2)})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScope('today');
                    onUpdatePaymentConfig({ defaultScope: 'today' });
                  }}
                  className={`cursor-pointer rounded-md px-2 py-1.5 text-xs font-semibold transition ${
                    scope === 'today'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Today Due (₹{dueTodayInr.toFixed(2)})
                </button>
              </div>

              {/* Payment Rail Mode */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setMethod('upi_qr')}
                  className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition ${
                    method === 'upi_qr'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  <span>Direct UPI QR</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMethod('bbps_discom')}
                  className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition ${
                    method === 'bbps_discom'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Building2 className="h-3.5 w-3.5" />
                  <span>BBPS (TGSPDCL)</span>
                </button>
              </div>
            </div>

            {/* Scannable QR Display */}
            <div className="my-4 flex flex-col items-center">
              <div className="rounded-xl border-2 border-slate-200 bg-white p-3 shadow-xs">
                {qrUrl ? (
                  <img
                    src={qrUrl}
                    alt={`Payment QR for INR ${qrInfo.amountInr.toFixed(2)}`}
                    className="h-44 w-44"
                  />
                ) : (
                  <div className="flex h-44 w-44 items-center justify-center text-slate-400">
                    Generating QR...
                  </div>
                )}
              </div>

              <div className="mt-2.5 text-center">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Amount Payable Now
                </div>
                <div className="meter-digits text-2xl font-bold text-slate-900">
                  ₹{qrInfo.amountInr.toFixed(2)}
                </div>
                <div className="text-[11px] text-slate-500">
                  Gross {scope === 'cycle' ? 'Cycle' : 'Today'}: ₹{activeGrossAmount.toFixed(2)} ·{' '}
                  {activeUnits.toFixed(3)} kWh ({bill.tierId})
                </div>
              </div>

              <span
                className={`mt-2 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                  qrInfo.isLiveUpiVpa
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                {qrInfo.modeLabel}
              </span>
            </div>

            {/* Simulate Payment / Receipt Trigger */}
            <div className="w-full space-y-2">
              {qrInfo.isLiveUpiVpa && qrInfo.payable && (
                <a
                  href={qrInfo.payload}
                  className="block w-full rounded-lg border border-emerald-600 bg-emerald-50 py-2 text-center text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                >
                  Open in PhonePe / GPay / UPI App
                </a>
              )}

              <button
                type="button"
                disabled={!qrInfo.payable}
                onClick={handleConfirmDemoPay}
                className="w-full cursor-pointer rounded-lg bg-emerald-600 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {qrInfo.payable
                  ? `Simulate Scan & Mark ₹${qrInfo.amountInr.toFixed(2)} Paid ✓`
                  : 'Balance Paid (₹0.00 Due)'}
              </button>

              {lastReceipt && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-2.5 text-[11px] text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <div className="font-bold">
                      Demo Receipt Recorded: ₹{lastReceipt.amountInr.toFixed(2)}
                    </div>
                    <div className="meter-digits text-[10px]">Ref: {lastReceipt.id}</div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Configuration, BBPS Explanation & Receipt Ledger */}
          <div className="space-y-3.5">
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-[11px] text-amber-950">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div>
                  <strong>Live Payment Disclosure:</strong> Paying a DISCOM directly (TGSPDCL)
                  requires NPCI <strong>Bharat Connect (BBPS)</strong> API keys (via Setu, Cashfree,
                  or Razorpay). Entering your own valid UPI ID below creates a{' '}
                  <strong>real scannable NPCI UPI QR</strong> for rental/sub-meter collection;
                  without a VPA or BBPS key, the QR operates in Demo Preview mode.
                </div>
              </div>
            </div>

            {/* Settings Inputs */}
            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5">
              <h4 className="font-bold text-slate-900">Consumer &amp; Payee Details</h4>

              <label className="block">
                <span className="text-[11px] font-semibold text-slate-600">
                  TGSPDCL Unique Service / Consumer No. (for BBPS Fetch)
                </span>
                <input
                  type="text"
                  value={paymentConfig.serviceNumber}
                  onChange={(e) => onUpdatePaymentConfig({ serviceNumber: e.target.value })}
                  className="meter-digits mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                />
              </label>

              <label className="block">
                <span className="text-[11px] font-semibold text-slate-600">
                  Direct Sub-Meter / Landlord UPI ID (VPA, e.g. <code>merchant@okicici</code>)
                </span>
                <input
                  type="text"
                  value={paymentConfig.payeeUpiId}
                  onChange={(e) => onUpdatePaymentConfig({ payeeUpiId: e.target.value })}
                  placeholder="Optional: enter valid UPI ID for real scan"
                  className="meter-digits mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                />
                {paymentConfig.payeeUpiId.trim() !== '' && !hasValidVpa && (
                  <span className="mt-0.5 block text-[10px] font-semibold text-rose-600">
                    Enter a valid UPI ID format like name@bank
                  </span>
                )}
              </label>

              <label className="block">
                <span className="text-[11px] font-semibold text-slate-600">Payee Display Name</span>
                <input
                  type="text"
                  value={paymentConfig.payeeName}
                  onChange={(e) => onUpdatePaymentConfig({ payeeName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                />
              </label>
            </div>

            {/* Payment Receipt History */}
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="mb-2 flex items-center gap-1.5 font-bold text-slate-900">
                <ReceiptText className="h-4 w-4 text-emerald-600" />
                <span>Payment Receipts ({paymentHistory.length})</span>
              </div>

              {paymentHistory.length === 0 ? (
                <p className="text-[11px] text-slate-500">
                  No simulated payments recorded yet. Click &ldquo;Simulate Scan &amp; Mark Paid&rdquo;
                  to test live balance clearing.
                </p>
              ) : (
                <div className="slim-scroll max-h-40 space-y-1.5 overflow-y-auto">
                  {paymentHistory.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5"
                    >
                      <div>
                        <div className="meter-digits font-bold text-slate-800">{r.id}</div>
                        <div className="text-[10px] text-slate-500">
                          {r.scope.toUpperCase()} · {r.unitsAtPaymentKwh.toFixed(2)} kWh ·{' '}
                          {new Date(r.timestampIso).toLocaleTimeString('en-IN', {
                            timeZone: 'Asia/Kolkata',
                          })}
                        </div>
                      </div>
                      <span className="meter-digits font-bold text-emerald-700">
                        ₹{r.amountInr.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
