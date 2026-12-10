import type {
  PaymentConfig,
  PaymentMethodMode,
  PaymentReceiptRecord,
  PaymentTargetScope,
} from '../types/meter';

export interface QrPayloadResult {
  payload: string;
  amountInr: number;
  payable: boolean;
  isLiveUpiVpa: boolean;
  isDemoPreview: boolean;
  modeLabel: string;
}

export function isValidUpiVpa(vpa: string): boolean {
  const trimmed = vpa.trim();
  return /^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(trimmed);
}

/**
 * Generates either a standard NPCI UPI intent URI (when a valid Payee UPI VPA is configured
 * for sub-metering / landlord collection) or an explicitly labeled Bharat Connect / BBPS demo
 * preview QR payload tied to the exact live INR amount on the display.
 */
export function buildPaymentQrPayload(params: {
  deviceId: string;
  amountInr: number;
  unitsKwh: number;
  tierId: string;
  scope: PaymentTargetScope;
  method: PaymentMethodMode;
  config: PaymentConfig;
}): QrPayloadResult {
  const safeAmount = Math.max(0, Number.isFinite(params.amountInr) ? params.amountInr : 0);
  const roundedAmount = Number(safeAmount.toFixed(2));
  const payable = roundedAmount >= 0.01;
  const cleanDeviceId = params.deviceId.trim() || 'PWR-HYD-1001';
  const note = `Dev:${cleanDeviceId} ${params.scope === 'cycle' ? 'Cycle' : 'Today'} ${params.unitsKwh.toFixed(2)}kWh`;

  if (params.method === 'upi_qr' && isValidUpiVpa(params.config.payeeUpiId)) {
    const query = new URLSearchParams({
      pa: params.config.payeeUpiId.trim(),
      pn: params.config.payeeName.trim() || 'Smart Energy Meter',
      am: roundedAmount.toFixed(2),
      cu: 'INR',
      tn: note.slice(0, 50),
    });
    return {
      payload: `upi://pay?${query.toString()}`,
      amountInr: roundedAmount,
      payable,
      isLiveUpiVpa: true,
      isDemoPreview: false,
      modeLabel: `Live UPI VPA (${cleanDeviceId})`,
    };
  }

  const serviceNo = params.config.serviceNumber.trim() || 'TGSPDCL-DEMO-USC';
  const payload =
    params.method === 'bbps_discom'
      ? `BHARAT-CONNECT-DEMO|DEV:${cleanDeviceId}|BILLER:TGSPDCL|USC:${serviceNo}|AMT:INR-${roundedAmount.toFixed(2)}|UNITS:${params.unitsKwh.toFixed(3)}|TIER:${params.tierId}`
      : `SMART-METER-DIRECT-PAY|DEV:${cleanDeviceId}|AMT:INR-${roundedAmount.toFixed(2)}|NOTE:${note}`;

  return {
    payload,
    amountInr: roundedAmount,
    payable,
    isLiveUpiVpa: false,
    isDemoPreview: true,
    modeLabel:
      params.method === 'bbps_discom'
        ? `BBPS Direct Device (${cleanDeviceId})`
        : `Direct Device QR (${cleanDeviceId})`,
  };
}

export function createSimulatedPaymentReceipt(params: {
  deviceId: string;
  scope: PaymentTargetScope;
  method: PaymentMethodMode;
  amountInr: number;
  unitsAtPaymentKwh: number;
  tierId: string;
  serviceNumber: string;
  nowMs?: number;
}): PaymentReceiptRecord {
  const now = params.nowMs ?? Date.now();
  const prefix = params.method === 'bbps_discom' ? 'BBPS-DEV' : 'UPI-DEV';
  const suffix = String(now).slice(-6);
  return {
    id: `${prefix}-${suffix}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    timestampIso: new Date(now).toISOString(),
    deviceId: params.deviceId.trim() || 'PWR-HYD-1001',
    scope: params.scope,
    method: params.method,
    amountInr: Number(Math.max(0, params.amountInr).toFixed(2)),
    unitsAtPaymentKwh: params.unitsAtPaymentKwh,
    tierId: params.tierId,
    serviceNumber: params.serviceNumber.trim() || 'TGSPDCL-DEMO-USC',
    isSimulatedDemo: true,
  };
}
