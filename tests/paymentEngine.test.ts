import { describe, expect, it } from 'vitest';
import {
  buildPaymentQrPayload,
  createSimulatedPaymentReceipt,
  isValidUpiVpa,
} from '../src/engines/paymentEngine';
import type { PaymentConfig } from '../src/types/meter';

const baseConfig: PaymentConfig = {
  serviceNumber: 'TGSPDCL-104298731',
  consumerName: 'Hyderabad Household (LT-I)',
  payeeUpiId: '',
  payeeName: 'Smart Meter Billing',
  defaultScope: 'cycle',
};

describe('paymentEngine — live display UPI QR & Bharat Connect preview', () => {
  it('builds a real NPCI upi://pay QR URI matching exact display rupees when valid VPA is configured', () => {
    const cfg: PaymentConfig = { ...baseConfig, payeeUpiId: 'landlord@okicici' };
    expect(isValidUpiVpa(cfg.payeeUpiId)).toBe(true);

    const qr = buildPaymentQrPayload({
      deviceId: 'PWR-HYD-1002',
      amountInr: 348.5,
      unitsKwh: 100.0,
      tierId: 'LT-I(A)',
      scope: 'cycle',
      method: 'upi_qr',
      config: cfg,
    });

    expect(qr.payable).toBe(true);
    expect(qr.isLiveUpiVpa).toBe(true);
    expect(qr.isDemoPreview).toBe(false);
    expect(qr.payload.startsWith('upi://pay?')).toBe(true);
    expect(qr.payload).toContain('pa=landlord%40okicici');
    expect(qr.payload).toContain('am=348.50');
    expect(qr.payload).toContain('PWR-HYD-1002');
    expect(qr.payload).toContain('cu=INR');
  });

  it('produces explicitly labeled Bharat Connect / UPI Demo Preview payloads when no VPA or BBPS mode is selected', () => {
    const bbps = buildPaymentQrPayload({
      deviceId: 'PWR-HYD-1003',
      amountInr: 1450.25,
      unitsKwh: 260.4,
      tierId: 'LT-I(B)(ii)',
      scope: 'cycle',
      method: 'bbps_discom',
      config: baseConfig,
    });

    expect(bbps.payable).toBe(true);
    expect(bbps.isDemoPreview).toBe(true);
    expect(bbps.payload).toContain('BHARAT-CONNECT-DEMO');
    expect(bbps.payload).toContain('PWR-HYD-1003');
    expect(bbps.payload).toContain('TGSPDCL-104298731');
    expect(bbps.payload).toContain('1450.25');

    const zeroDue = buildPaymentQrPayload({
      deviceId: 'PWR-HYD-1001',
      amountInr: 0,
      unitsKwh: 0,
      tierId: 'LT-I(A)',
      scope: 'today',
      method: 'upi_qr',
      config: baseConfig,
    });
    expect(zeroDue.payable).toBe(false);
  });

  it('records simulated demo receipts with clear non-production audit metadata', () => {
    const rec = createSimulatedPaymentReceipt({
      deviceId: 'PWR-HYD-1002',
      scope: 'cycle',
      method: 'bbps_discom',
      amountInr: 500.75,
      unitsAtPaymentKwh: 120.5,
      tierId: 'LT-I(B)(i)',
      serviceNumber: 'TGSPDCL-104298731',
      nowMs: 1796590000000,
    });
    expect(rec.id.startsWith('BBPS-DEV-')).toBe(true);
    expect(rec.deviceId).toBe('PWR-HYD-1002');
    expect(rec.amountInr).toBe(500.75);
    expect(rec.isSimulatedDemo).toBe(true);
  });
});
