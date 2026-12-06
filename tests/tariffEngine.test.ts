import { describe, expect, it } from 'vitest';
import {
  OFFICIAL_TGSPDCL_DATASET,
  calculateCycleBill,
  calculateTodayEnergyCostDelta,
  reconcileCycleDailyAllocations,
} from '../src/engines/tariffEngine';
import type { BillingOptions } from '../src/types/tariff';

const baseOptions: BillingOptions = {
  sanctionedLoadKw: 2,
  gruhaJyothiEligible: false,
  greenTariffOptIn: false,
  fsaPerUnit: 0,
  includeTrueUpRecovery: false,
  trueUpMonthlyHistoricalKwh: 0,
  trueUpRatePerUnit: 0,
};

describe('tariffEngine — TGSPDCL FY 2026-27 LT-I Domestic official rules', () => {
  it('computes LT-I(A) up to 100 units accurately (energy + fixed + customer + duty)', () => {
    const bill50 = calculateCycleBill(50, OFFICIAL_TGSPDCL_DATASET, baseOptions);
    expect(bill50.tierId).toBe('LT-I(A)');
    expect(bill50.energyChargesInr).toBeCloseTo(50 * 1.95, 6); // 97.50
    expect(bill50.fixedChargesInr).toBeCloseTo(20, 6); // 2 kW * Rs 10
    expect(bill50.customerChargesInr).toBe(40);
    expect(bill50.electricityDutyInr).toBeCloseTo(50 * 0.06, 6); // 3.00
    expect(bill50.totalPayableInr).toBeCloseTo(160.5, 6);

    const bill100 = calculateCycleBill(100, OFFICIAL_TGSPDCL_DATASET, baseOptions);
    expect(bill100.tierId).toBe('LT-I(A)');
    expect(bill100.energyChargesInr).toBeCloseTo(50 * 1.95 + 50 * 3.1, 6); // 252.50
    expect(bill100.customerChargesInr).toBe(70);
    expect(bill100.electricityDutyInr).toBeCloseTo(6.0, 6);
    expect(bill100.totalPayableInr).toBeCloseTo(252.5 + 20 + 70 + 6, 6); // 348.50
  });

  it('re-prices ALL units 0-100 when crossing 100 kWh into LT-I(B)(i)', () => {
    const bill101 = calculateCycleBill(101, OFFICIAL_TGSPDCL_DATASET, baseOptions);
    expect(bill101.tierId).toBe('LT-I(B)(i)');
    // 100 * 3.40 + 1 * 4.80 = 344.80
    expect(bill101.energyChargesInr).toBeCloseTo(344.8, 6);
    expect(bill101.customerChargesInr).toBe(90);
    expect(bill101.fixedChargesInr).toBe(20);
    expect(bill101.electricityDutyInr).toBeCloseTo(101 * 0.06, 6);
    expect(bill101.totalPayableInr).toBeCloseTo(344.8 + 20 + 90 + 6.06, 6);
  });

  it('re-prices ALL units 0-200 when crossing 200 kWh into LT-I(B)(ii) and scales high slabs >800', () => {
    const bill201 = calculateCycleBill(201, OFFICIAL_TGSPDCL_DATASET, baseOptions);
    expect(bill201.tierId).toBe('LT-I(B)(ii)');
    // 200 * 5.10 + 1 * 7.70 = 1027.70
    expect(bill201.energyChargesInr).toBeCloseTo(1027.7, 6);
    expect(bill201.customerChargesInr).toBe(100);

    const bill850 = calculateCycleBill(850, OFFICIAL_TGSPDCL_DATASET, baseOptions);
    // 200*5.10 + 100*7.70 + 100*9.00 + 400*9.50 + 50*10.00
    // = 1020 + 770 + 900 + 3800 + 500 = 6990
    expect(bill850.energyChargesInr).toBeCloseTo(6990, 6);
    expect(bill850.fixedChargeRatePerKw).toBe(50); // Jumps to Rs 50/kW above 800 units
    expect(bill850.fixedChargesInr).toBeCloseTo(100, 6); // 2 kW * 50
    expect(bill850.customerChargesInr).toBe(160);
  });

  it('applies Gruha Jyothi zero bill ONLY when eligible and <= 200 units, reverting above 200 units', () => {
    const eligibleOptions: BillingOptions = { ...baseOptions, gruhaJyothiEligible: true };

    const bill180 = calculateCycleBill(180, OFFICIAL_TGSPDCL_DATASET, eligibleOptions);
    expect(bill180.gruhaJyothiApplied).toBe(true);
    expect(bill180.totalPayableInr).toBe(0);
    expect(bill180.subsidyAmountInr).toBeGreaterThan(0);

    const bill200 = calculateCycleBill(200, OFFICIAL_TGSPDCL_DATASET, eligibleOptions);
    expect(bill200.gruhaJyothiApplied).toBe(true);
    expect(bill200.totalPayableInr).toBe(0);

    const bill201 = calculateCycleBill(201, OFFICIAL_TGSPDCL_DATASET, eligibleOptions);
    expect(bill201.gruhaJyothiApplied).toBe(false);
    expect(bill201.subsidyAmountInr).toBe(0);
    expect(bill201.totalPayableInr).toBeCloseTo(1027.7 + 20 + 100 + 201 * 0.06, 6);
  });

  it('captures today tier-crossing repricing delta and reconciles daily allocations with cycle energy charges', () => {
    // 95 units before today + 10 units today = 105 units total (crossed 100-unit boundary!)
    const delta = calculateTodayEnergyCostDelta(105, 10, OFFICIAL_TGSPDCL_DATASET, baseOptions);
    expect(delta.priorBill.tierId).toBe('LT-I(A)');
    expect(delta.currentBill.tierId).toBe('LT-I(B)(i)');
    expect(delta.repricingDeltaInr).toBeGreaterThan(0);

    const archivedDays = [
      {
        dateIst: '2026-12-01',
        totalKwh: 50,
        marginalEnergyCostInr: 50 * (1.95 + 0.06),
        hourlyKwh: Array(24).fill(0),
        applianceKwh: {},
        applianceNames: {},
      },
      {
        dateIst: '2026-12-02',
        totalKwh: 45,
        marginalEnergyCostInr: 45 * (3.1 + 0.06),
        hourlyKwh: Array(24).fill(0),
        applianceKwh: {},
        applianceNames: {},
      },
    ];
    const todayLive = {
      dateIst: '2026-12-03',
      totalKwh: 10,
      marginalEnergyCostInr: delta.todayTotalEnergyCostInr,
      hourlyKwh: Array(24).fill(0),
      applianceKwh: {},
      applianceNames: {},
    };

    const rec = reconcileCycleDailyAllocations(archivedDays, todayLive, delta.currentBill);
    const sumReconciled = rec.allocations.reduce((s, a) => s + a.reconciledEnergyCostInr, 0);
    const expectedCycleEnergyAndDuty =
      delta.currentBill.energyChargesInr + delta.currentBill.electricityDutyInr;

    expect(sumReconciled).toBeCloseTo(expectedCycleEnergyAndDuty, 6);
    expect(rec.totalReconciledInr).toBeCloseTo(expectedCycleEnergyAndDuty, 6);
  });
});
