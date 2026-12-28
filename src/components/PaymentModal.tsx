import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Cpu,
  Plus,
  QrCode,
  ReceiptText,
  Search,
  Smartphone,
  X,
} from 'lucide-react';
import type {
  DeviceMeterRecord,
  PaymentConfig,
  PaymentMethodMode,
  PaymentReceiptRecord,
  PaymentTargetScope,
} from '../types/meter';
import type { DeviceBillLookupResult } from '../engines/deviceRegistry';
import { buildPaymentQrPayload, isValidUpiVpa } from '../engines/paymentEngine';

interface PaymentModalProps {
  open: boolean;
  activeDeviceId: string;
  deviceList: DeviceMeterRecord[];
  paymentConfig: PaymentConfig;
  paymentHistory: PaymentReceiptRecord[];
  lookupDeviceBill: (deviceIdQuery: string) => DeviceBillLookupResult | null;
  onRegisterDevice: (params: {
    deviceId: string;
    label: string;
    location?: string;
    initialCycleKwh?: number;
  }) => { ok: boolean; error?: string };
  onSwitchActiveDevice: (deviceId: string) => void;
  onClose: () => void;
  onUpdatePaymentConfig: (patch: Partial<PaymentConfig>) => void;
  onRecordPayment: (params: {
    deviceId?: string;
    scope: PaymentTargetScope;
    method: PaymentMethodMode;
    amountInr: number;
    unitsKwh: number;
    tierId: string;
  }) => PaymentReceiptRecord | null;
}

export function PaymentModal({
  open,
  activeDeviceId,
  deviceList,
  paymentConfig,
  paymentHistory,
  lookupDeviceBill,
  onRegisterDevice,
  onSwitchActiveDevice,
  onClose,
  onUpdatePaymentConfig,
  onRecordPayment,
}: PaymentModalProps) {
  const [deviceQuery, setDeviceQuery] = useState(activeDeviceId);
  const [fetchedDeviceId, setFetchedDeviceId] = useState(activeDeviceId);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [showAddDevice, setShowAddDevice] = useState(false);
  const [newDevId, setNewDevId] = useState('PWR-HYD-1011');
  const [newDevLabel, setNewDevLabel] = useState('2nd Floor Flat');
  const [newDevKwh, setNewDevKwh] = useState('75');
  const [addError, setAddError] = useState<string | null>(null);

  const [scope, setScope] = useState<PaymentTargetScope>(paymentConfig.defaultScope);
  const [method, setMethod] = useState<PaymentMethodMode>('upi_qr');
  const [qrUrl, setQrUrl] = useState<string>('');
  const [lastReceipt, setLastReceipt] = useState<PaymentReceiptRecord | null>(null);

  useEffect(() => {
    if (open) {
      setDeviceQuery(activeDeviceId);
      setFetchedDeviceId(activeDeviceId);
      setLookupError(null);
    }
  }, [open, activeDeviceId]);

  const targetSnapshot = lookupDeviceBill(fetchedDeviceId) ?? lookupDeviceBill(activeDeviceId);

  const activeAmount = targetSnapshot
    ? scope === 'cycle'
      ? targetSnapshot.dueCycleInr
      : targetSnapshot.dueTodayInr
    : 0;
  const activeGrossAmount = targetSnapshot
    ? scope === 'cycle'
      ? targetSnapshot.bill.totalPayableInr
      : targetSnapshot.todayCostInr
    : 0;
  const activeUnits = targetSnapshot
    ? scope === 'cycle'
      ? targetSnapshot.bill.units
      : targetSnapshot.device.todayKwh
    : 0;
  const activeTierId = targetSnapshot?.bill.tierId ?? 'LT-I(A)';
  const resolvedDeviceId = targetSnapshot?.device.deviceId ?? activeDeviceId;

  const qrInfo = useMemo(
    () =>
      buildPaymentQrPayload({
        deviceId: resolvedDeviceId,
        amountInr: activeAmount,
        unitsKwh: activeUnits,
        tierId: activeTierId,
        scope,
        method,
        config: {
          ...paymentConfig,
          serviceNumber: targetSnapshot?.device.linkedServiceNo ?? paymentConfig.serviceNumber,
        },
      }),
    [
      resolvedDeviceId,
      activeAmount,
      activeUnits,
      activeTierId,
      scope,
      method,
      paymentConfig,
      targetSnapshot?.device.linkedServiceNo,
    ]
  );

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    QRCode.toDataURL(qrInfo.payload, {
      width: 210,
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

  const handleFetchByDeviceId = (e: React.FormEvent) => {
    e.preventDefault();
    const res = lookupDeviceBill(deviceQuery);
    if (!res) {
      setLookupError(
        `Device ID "${deviceQuery.trim().toUpperCase()}" was not found. Check your device sticker or register it below.`
      );
      return;
    }
    setLookupError(null);
    setFetchedDeviceId(res.device.deviceId);
  };

  const handleQuickSelectDevice = (id: string) => {
    setDeviceQuery(id);
    setFetchedDeviceId(id);
    setLookupError(null);
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onRegisterDevice({
      deviceId: newDevId,
      label: newDevLabel,
      initialCycleKwh: Number(newDevKwh) || 0,
    });
    if (!res.ok) {
      setAddError(res.error ?? 'Could not register device.');
      return;
    }
    const clean = newDevId.trim().toUpperCase();
    setAddError(null);
    setShowAddDevice(false);
    setDeviceQuery(clean);
    setFetchedDeviceId(clean);
    setLookupError(null);
  };

  const handleConfirmDemoPay = () => {
    if (!qrInfo.payable || !targetSnapshot) return;
    const rec = onRecordPayment({
      deviceId: resolvedDeviceId,
      scope,
      method,
      amountInr: qrInfo.amountInr,
      unitsKwh: activeUnits,
      tierId: activeTierId,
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
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-2xl border border-slate-200 bg-[#F8FAFC] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between rounded-t-2xl border-b border-slate-200 bg-white px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h3 id="payment-modal-title" className="text-base font-bold text-slate-900">
                Pay by Unique Device Number (No Meter-Reader Paper Slip Needed)
              </h3>
              <p className="text-xs text-slate-500">
                Like PhonePe&apos;s Service Number lookup — enter your Smart Meter&apos;s Device ID
                to fetch its live units &amp; pay directly.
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

        <div className="slim-scroll space-y-4 overflow-y-auto p-5 text-xs">
          {/* PhonePe-Style Unique Device ID Fetch Bar */}
          <div className="rounded-xl border border-emerald-200 bg-white p-4 shadow-xs">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="device-lookup-input"
                className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-900"
              >
                <Cpu className="h-4 w-4 text-emerald-600" />
                <span>Step 1 · Enter Unique Device Number</span>
              </label>
              <button
                type="button"
                onClick={() => setShowAddDevice((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                <Plus className="h-3 w-3" />
                <span>Register New Device</span>
              </button>
            </div>

            <form onSubmit={handleFetchByDeviceId} className="flex flex-wrap gap-2">
              <input
                id="device-lookup-input"
                type="text"
                value={deviceQuery}
                onChange={(e) => setDeviceQuery(e.target.value)}
                placeholder="Enter Device ID (e.g. PWR-HYD-1001)"
                className="meter-digits min-w-[210px] flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-bold uppercase text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Fetch Device Bill</span>
              </button>
            </form>

            {lookupError && (
              <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-800">
                {lookupError}
              </div>
            )}

            {/* Quick Select Registered Devices */}
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500">Your Devices:</span>
              {deviceList.map((dev) => {
                const snap = lookupDeviceBill(dev.deviceId);
                const selected = resolvedDeviceId === dev.deviceId;
                return (
                  <button
                    key={dev.deviceId}
                    type="button"
                    onClick={() => handleQuickSelectDevice(dev.deviceId)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                      selected
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/50'
                    }`}
                  >
                    <span className="meter-digits font-bold">{dev.deviceId}</span>
                    <span className={selected ? 'text-emerald-100' : 'text-slate-500'}>
                      · {dev.label.split('(')[0].trim()} (₹
                      {snap ? snap.dueCycleInr.toFixed(0) : '0'})
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Inline Register New Device Form */}
            {showAddDevice && (
              <form
                onSubmit={handleRegisterSubmit}
                className="mt-3 grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-4"
              >
                <input
                  type="text"
                  value={newDevId}
                  onChange={(e) => setNewDevId(e.target.value)}
                  placeholder="ID e.g. PWR-HYD-1011"
                  className="meter-digits rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold uppercase text-slate-900"
                  required
                />
                <input
                  type="text"
                  value={newDevLabel}
                  onChange={(e) => setNewDevLabel(e.target.value)}
                  placeholder="Room / Floor name"
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                  required
                />
                <input
                  type="number"
                  min={0}
                  step="0.1"
                  value={newDevKwh}
                  onChange={(e) => setNewDevKwh(e.target.value)}
                  placeholder="Initial kWh"
                  className="meter-digits rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                />
                <button
                  type="submit"
                  className="cursor-pointer rounded bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  Add Device
                </button>
                {addError && (
                  <div className="col-span-full text-[11px] font-semibold text-rose-700">
                    {addError}
                  </div>
                )}
              </form>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Left Column: Fetched Device Bill + Scannable QR */}
            <div className="flex flex-col items-center justify-between rounded-xl border border-slate-200 bg-white p-4">
              {targetSnapshot && (
                <div className="mb-3 w-full rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="meter-digits text-sm font-extrabold text-slate-900">
                        {targetSnapshot.device.deviceId}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-600">
                        {targetSnapshot.device.label}
                      </div>
                    </div>
                    {!targetSnapshot.isActiveOnMeter ? (
                      <button
                        type="button"
                        onClick={() => onSwitchActiveDevice(targetSnapshot.device.deviceId)}
                        className="cursor-pointer rounded border border-emerald-300 bg-white px-2 py-1 text-[10px] font-bold text-emerald-800 hover:bg-emerald-50"
                      >
                        Show on Meter
                      </button>
                    ) : (
                      <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        Active on Meter
                      </span>
                    )}
                  </div>

                  <div className="mt-2 grid grid-cols-3 gap-2 border-t border-slate-200 pt-2 text-[11px]">
                    <div>
                      <span className="text-slate-500">Live Units</span>
                      <div className="meter-digits font-bold text-slate-900">
                        {targetSnapshot.bill.units.toFixed(2)} kWh
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-500">Tariff Tier</span>
                      <div className="font-bold text-emerald-700">{targetSnapshot.bill.tierId}</div>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-500">Paid So Far</span>
                      <div className="meter-digits font-bold text-slate-900">
                        ₹{targetSnapshot.device.paidCycleInr.toFixed(2)}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="w-full space-y-2.5">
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
                    Cycle Due (₹{targetSnapshot ? targetSnapshot.dueCycleInr.toFixed(2) : '0.00'})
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
                    Today Due (₹{targetSnapshot ? targetSnapshot.dueTodayInr.toFixed(2) : '0.00'})
                  </button>
                </div>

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
              <div className="my-3.5 flex flex-col items-center">
                <div className="rounded-xl border-2 border-slate-200 bg-white p-2.5 shadow-xs">
                  {qrUrl ? (
                    <img
                      src={qrUrl}
                      alt={`Payment QR for ${resolvedDeviceId} INR ${qrInfo.amountInr.toFixed(2)}`}
                      className="h-40 w-40"
                    />
                  ) : (
                    <div className="flex h-40 w-40 items-center justify-center text-slate-400">
                      Generating QR...
                    </div>
                  )}
                </div>

                <div className="mt-2 text-center">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Payable for {resolvedDeviceId}
                  </div>
                  <div className="meter-digits text-2xl font-bold text-slate-900">
                    ₹{qrInfo.amountInr.toFixed(2)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Gross {scope === 'cycle' ? 'Cycle' : 'Today'}: ₹{activeGrossAmount.toFixed(2)}{' '}
                    · {activeUnits.toFixed(3)} kWh
                  </div>
                </div>

                <span
                  className={`mt-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                    qrInfo.isLiveUpiVpa
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                  }`}
                >
                  {qrInfo.modeLabel}
                </span>
              </div>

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
                    ? `Make demo payment of ₹${qrInfo.amountInr.toFixed(2)} for ${resolvedDeviceId}`
                    : `${resolvedDeviceId} has nothing due`}
                </button>

                {lastReceipt && (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-2.5 text-[11px] text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <div>
                      <div className="font-bold">
                        Demo payment of ₹{lastReceipt.amountInr.toFixed(2)} for{' '}
                        {lastReceipt.deviceId}. No money moved.
                      </div>
                      <div className="meter-digits text-[10px]">Ref: {lastReceipt.id}</div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Configuration, Disclosure & Multi-Device Receipts */}
            <div className="space-y-3.5">
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-[11px] text-amber-950">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <div>
                    <strong>How Direct Device Billing Works:</strong> Each installed Smart Meter has
                    a unique serial ID (<code>PWR-HYD-1001</code>, <code>1002</code>,{' '}
                    <code>1003</code>) streaming live units without waiting for staff visits. For
                    sub-meters/rentals, entering your UPI ID generates a real scannable{' '}
                    <strong>NPCI UPI QR</strong>; for official TGSPDCL DISCOM settlement, live{' '}
                    <strong>Bharat Connect (BBPS)</strong> merchant keys are required (shown here in
                    demo preview mode).
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5">
                <h4 className="font-bold text-slate-900">UPI / DISCOM Configuration</h4>

                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-600">
                    Linked TGSPDCL Service No. (for BBPS Mapping)
                  </span>
                  <input
                    type="text"
                    value={targetSnapshot?.device.linkedServiceNo ?? paymentConfig.serviceNumber}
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
                    placeholder="Optional: enter valid UPI ID for real phone scan"
                    className="meter-digits mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                  />
                  {paymentConfig.payeeUpiId.trim() !== '' && !hasValidVpa && (
                    <span className="mt-0.5 block text-[10px] font-semibold text-rose-600">
                      Enter a valid UPI ID format like name@bank
                    </span>
                  )}
                </label>

                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-600">
                    Payee Display Name
                  </span>
                  <input
                    type="text"
                    value={paymentConfig.payeeName}
                    onChange={(e) => onUpdatePaymentConfig({ payeeName: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                  />
                </label>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="mb-2 flex items-center gap-1.5 font-bold text-slate-900">
                  <ReceiptText className="h-4 w-4 text-emerald-600" />
                  <span>Device Payment Receipts ({paymentHistory.length})</span>
                </div>

                {paymentHistory.length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    No device payments recorded yet. Pick a Device ID above (e.g.{' '}
                    <code>PWR-HYD-1002</code>) and pay to test.
                  </p>
                ) : (
                  <div className="slim-scroll max-h-44 space-y-1.5 overflow-y-auto">
                    {paymentHistory.map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5"
                      >
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[9px] font-bold text-slate-800">
                              {r.deviceId}
                            </span>
                            <span className="meter-digits font-bold text-slate-800">{r.id}</span>
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-500">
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
    </div>
  );
}
