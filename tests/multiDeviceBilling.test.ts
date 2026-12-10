import { describe, expect, it } from 'vitest';
import {
  applyPaymentToDevice,
  lookupDeviceBill,
  registerNewDevice,
  switchActiveDevice,
} from '../src/engines/deviceRegistry';
import { buildPaymentQrPayload, createSimulatedPaymentReceipt } from '../src/engines/paymentEngine';
import { OFFICIAL_TGSPDCL_DATASET } from '../src/engines/tariffEngine';
import { createInitialSimulationState } from '../src/store/defaults';

describe('deviceRegistry — unique multi-device ID lookup & direct device billing', () => {
  it('initializes three unique Smart Meter devices across distinct TGSPDCL tariff tiers', () => {
    const state = createInitialSimulationState('realtime', Date.UTC(2026, 11, 6, 8, 0, 0));

    const d1 = lookupDeviceBill(state, 'pwr-hyd-1001', OFFICIAL_TGSPDCL_DATASET)!;
    const d2 = lookupDeviceBill(state, 'PWR-HYD-1002', OFFICIAL_TGSPDCL_DATASET)!;
    const d3 = lookupDeviceBill(state, 'PWR-HYD-1003', OFFICIAL_TGSPDCL_DATASET)!;

    expect(d1).not.toBeNull();
    expect(d2).not.toBeNull();
    expect(d3).not.toBeNull();

    expect(d1.bill.tierId).toBe('LT-I(A)');
    expect(d2.bill.tierId).toBe('LT-I(B)(i)');
    expect(d3.bill.tierId).toBe('LT-I(B)(ii)');

    expect(d2.dueCycleInr).toBeGreaterThan(600);
    expect(d3.dueCycleInr).toBeGreaterThan(1400);
    expect(lookupDeviceBill(state, 'UNKNOWN-999', OFFICIAL_TGSPDCL_DATASET)).toBeNull();
  });

  it('pays an inactive device by its unique Device ID without altering other devices', () => {
    const state = createInitialSimulationState('realtime', Date.UTC(2026, 11, 6, 8, 0, 0));
    const beforeD2 = lookupDeviceBill(state, 'PWR-HYD-1002', OFFICIAL_TGSPDCL_DATASET)!;
    const beforeD3 = lookupDeviceBill(state, 'PWR-HYD-1003', OFFICIAL_TGSPDCL_DATASET)!;

    const receipt = createSimulatedPaymentReceipt({
      deviceId: 'PWR-HYD-1002',
      scope: 'cycle',
      method: 'upi_qr',
      amountInr: beforeD2.dueCycleInr,
      unitsAtPaymentKwh: beforeD2.bill.units,
      tierId: beforeD2.bill.tierId,
      serviceNumber: beforeD2.device.linkedServiceNo,
    });

    const afterPay = applyPaymentToDevice(state, {
      targetDeviceId: 'PWR-HYD-1002',
      scope: 'cycle',
      receipt,
    });

    const afterD2 = lookupDeviceBill(afterPay, 'PWR-HYD-1002', OFFICIAL_TGSPDCL_DATASET)!;
    const afterD3 = lookupDeviceBill(afterPay, 'PWR-HYD-1003', OFFICIAL_TGSPDCL_DATASET)!;

    // Sub-paisa internal float residual (< 0.005 INR) settles cleanly to 0.00 INR payable
    expect(afterD2.dueCycleInr).toBeLessThan(0.005);
    const qrAfter = buildPaymentQrPayload({
      deviceId: 'PWR-HYD-1002',
      amountInr: afterD2.dueCycleInr,
      unitsKwh: afterD2.bill.units,
      tierId: afterD2.bill.tierId,
      scope: 'cycle',
      method: 'upi_qr',
      config: afterPay.settings.paymentConfig,
    });
    expect(qrAfter.payable).toBe(false);
    expect(afterD3.dueCycleInr).toBeCloseTo(beforeD3.dueCycleInr, 6);
    expect(afterPay.paymentHistory).toHaveLength(1);
    expect(afterPay.paymentHistory[0].deviceId).toBe('PWR-HYD-1002');
  });

  it('registers new unique Device IDs and switches active device cleanly', () => {
    const state = createInitialSimulationState('realtime', Date.UTC(2026, 11, 6, 8, 0, 0));

    const dup = registerNewDevice(state, { deviceId: 'PWR-HYD-1001', label: 'Duplicate' });
    expect(dup.ok).toBe(false);

    const added = registerNewDevice(state, {
      deviceId: 'pwr-hyd-1004',
      label: 'Rooftop EV Charger',
      initialCycleKwh: 40,
    });
    expect(added.ok).toBe(true);

    const switched = switchActiveDevice(added.state, 'PWR-HYD-1004');
    expect(switched.activeDeviceId).toBe('PWR-HYD-1004');
    expect(switched.cycleKwh).toBeCloseTo(40, 6);

    const snap = lookupDeviceBill(switched, 'PWR-HYD-1004', OFFICIAL_TGSPDCL_DATASET)!;
    expect(snap.isActiveOnMeter).toBe(true);
    expect(snap.bill.units).toBeCloseTo(40, 6);
  });
});
