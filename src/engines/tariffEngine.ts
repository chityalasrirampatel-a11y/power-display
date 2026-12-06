import officialDatasetJson from '../../data/tgspdcl-lt1-fy2026-27.json';
import type { DailyArchiveRecord } from '../types/meter';
import type {
  BillCalculationResult,
  BillingOptions,
  ManualTariffOverrides,
  ReconciledDailyAllocation,
  SlabLineItem,
  TariffDataset,
  TariffTier,
} from '../types/tariff';

export const OFFICIAL_TGSPDCL_DATASET: TariffDataset = officialDatasetJson as TariffDataset;

/**
 * Explicit illustrative fallback dataset used ONLY when no verified dataset or manual override is selected.
 * Values are intentionally distinct and labeled as illustrative only.
 */
export const ILLUSTRATIVE_FALLBACK_DATASET: TariffDataset = {
  ...OFFICIAL_TGSPDCL_DATASET,
  datasetVersion: 'ILLUSTRATIVE-DEMO-1.0',
  financialYear: 'Illustrative',
  effectiveFrom: 'N/A',
  effectiveTo: 'N/A',
  verifiedAt: '',
  utility: {
    ...OFFICIAL_TGSPDCL_DATASET.utility,
    code: 'ILLUSTRATIVE',
    name: 'Illustrative Sample Domestic Tariff (NOT Official Live Rates)',
  },
  tiers: [
    {
      id: 'ILLUS-A',
      label: 'Illustrative Tier A (<= 100 units)',
      minUnitsExclusive: -1,
      maxUnitsInclusive: 100,
      fixedChargePerKw: 15,
      slabs: [
        { from: 0, to: 50, ratePerUnit: 2.5, label: '0 - 50 units (Illustrative)' },
        { from: 50, to: 100, ratePerUnit: 3.5, label: '51 - 100 units (Illustrative)' },
      ],
    },
    {
      id: 'ILLUS-B',
      label: 'Illustrative Tier B (> 100 units)',
      minUnitsExclusive: 100,
      maxUnitsInclusive: null,
      fixedChargePerKw: 20,
      slabs: [
        { from: 0, to: 100, ratePerUnit: 4.0, label: '0 - 100 units (Illustrative)' },
        { from: 100, to: 300, ratePerUnit: 6.0, label: '101 - 300 units (Illustrative)' },
        { from: 300, to: null, ratePerUnit: 8.5, label: 'Above 300 units (Illustrative)' },
      ],
    },
  ],
};

export function createDefaultManualOverrides(dataset: TariffDataset = OFFICIAL_TGSPDCL_DATASET): ManualTariffOverrides {
  return {
    enabled: false,
    tierARate0To50: dataset.tiers[0].slabs[0].ratePerUnit,
    tierARate51To100: dataset.tiers[0].slabs[1].ratePerUnit,
    tierBRate0To100: dataset.tiers[1].slabs[0].ratePerUnit,
    tierBRate101To200: dataset.tiers[1].slabs[1].ratePerUnit,
    tierCRate0To200: dataset.tiers[2].slabs[0].ratePerUnit,
    tierCRate201To300: dataset.tiers[2].slabs[1].ratePerUnit,
    tierCRate301To400: dataset.tiers[2].slabs[2].ratePerUnit,
    tierCRate401To800: dataset.tiers[2].slabs[3].ratePerUnit,
    tierCRateAbove800: dataset.tiers[2].slabs[4].ratePerUnit,
    fixedChargePerKwUpTo800: dataset.tiers[0].fixedChargePerKw,
    fixedChargePerKwAbove800: dataset.tiers[2].highUsageFixedChargePerKw ?? 50,
    electricityDutyPerUnit: dataset.statutoryCharges.electricityDutyPerUnit,
  };
}

export function applyManualOverrides(
  baseDataset: TariffDataset,
  overrides: ManualTariffOverrides
): TariffDataset {
  if (!overrides.enabled) return baseDataset;
  const clampRate = (v: number) => (Number.isFinite(v) && v >= 0 ? v : 0);

  return {
    ...baseDataset,
    datasetVersion: `${baseDataset.datasetVersion}-MANUAL`,
    tiers: [
      {
        ...baseDataset.tiers[0],
        fixedChargePerKw: clampRate(overrides.fixedChargePerKwUpTo800),
        slabs: [
          { ...baseDataset.tiers[0].slabs[0], ratePerUnit: clampRate(overrides.tierARate0To50) },
          { ...baseDataset.tiers[0].slabs[1], ratePerUnit: clampRate(overrides.tierARate51To100) },
        ],
      },
      {
        ...baseDataset.tiers[1],
        fixedChargePerKw: clampRate(overrides.fixedChargePerKwUpTo800),
        slabs: [
          { ...baseDataset.tiers[1].slabs[0], ratePerUnit: clampRate(overrides.tierBRate0To100) },
          { ...baseDataset.tiers[1].slabs[1], ratePerUnit: clampRate(overrides.tierBRate101To200) },
        ],
      },
      {
        ...baseDataset.tiers[2],
        fixedChargePerKw: clampRate(overrides.fixedChargePerKwUpTo800),
        highUsageFixedChargePerKw: clampRate(overrides.fixedChargePerKwAbove800),
        slabs: [
          { ...baseDataset.tiers[2].slabs[0], ratePerUnit: clampRate(overrides.tierCRate0To200) },
          { ...baseDataset.tiers[2].slabs[1], ratePerUnit: clampRate(overrides.tierCRate201To300) },
          { ...baseDataset.tiers[2].slabs[2], ratePerUnit: clampRate(overrides.tierCRate301To400) },
          { ...baseDataset.tiers[2].slabs[3], ratePerUnit: clampRate(overrides.tierCRate401To800) },
          { ...baseDataset.tiers[2].slabs[4], ratePerUnit: clampRate(overrides.tierCRateAbove800) },
        ],
      },
    ],
    statutoryCharges: {
      ...baseDataset.statutoryCharges,
      electricityDutyPerUnit: clampRate(overrides.electricityDutyPerUnit),
    },
  };
}

export function selectTierForUnits(units: number, dataset: TariffDataset): TariffTier {
  const safeUnits = Math.max(0, units);
  for (const tier of dataset.tiers) {
    const aboveMin = safeUnits > tier.minUnitsExclusive;
    const withinMax = tier.maxUnitsInclusive === null || safeUnits <= tier.maxUnitsInclusive;
    if (aboveMin && withinMax) {
      return tier;
    }
  }
  return dataset.tiers[dataset.tiers.length - 1];
}

export function getCustomerChargeForUnits(units: number, dataset: TariffDataset): number {
  const safeUnits = Math.max(0, units);
  for (const bracket of dataset.customerChargeBrackets) {
    if (safeUnits <= (bracket.to ?? Infinity)) {
      return bracket.chargeInr;
    }
  }
  const last = dataset.customerChargeBrackets[dataset.customerChargeBrackets.length - 1];
  return last ? last.chargeInr : 0;
}

function getNextThresholdInfo(
  units: number,
  dataset: TariffDataset,
  gruhaJyothiEligible: boolean
): {
  nextThresholdUnits: number | null;
  nextThresholdLabel: string | null;
  unitsToNextThreshold: number | null;
} {
  const isIllustrative = dataset.datasetVersion.startsWith('ILLUSTRATIVE');
  const thresholds = isIllustrative
    ? [
        { limit: 50, label: 'Slab step -> Rs 3.50/u' },
        { limit: 100, label: 'Tier jump -> Illustrative B (re-prices prior units)' },
        { limit: 300, label: 'Slab step -> Rs 8.50/u' },
      ]
    : [
        { limit: 50, label: 'Slab step -> Rs 3.10/u & Customer Rs 70' },
        { limit: 100, label: 'Tier jump LT-I(B)(i) -> re-prices units 0-100 to Rs 3.40/u' },
        {
          limit: 200,
          label: gruhaJyothiEligible
            ? 'Tier jump LT-I(B)(ii) -> re-prices 0-200 to Rs 5.10/u & exits Gruha Jyothi'
            : 'Tier jump LT-I(B)(ii) -> re-prices units 0-200 to Rs 5.10/u',
        },
        { limit: 300, label: 'Slab step -> Rs 7.70 -> Rs 9.00/u & Customer Rs 120' },
        { limit: 400, label: 'Slab step -> Rs 9.00 -> Rs 9.50/u & Customer Rs 140' },
        { limit: 800, label: 'High-usage step -> Rs 10.00/u & Fixed Rs 50/kW' },
      ];

  for (const t of thresholds) {
    if (units < t.limit) {
      return {
        nextThresholdUnits: t.limit,
        nextThresholdLabel: t.label,
        unitsToNextThreshold: t.limit - units,
      };
    }
  }
  return {
    nextThresholdUnits: null,
    nextThresholdLabel: null,
    unitsToNextThreshold: null,
  };
}

/**
 * Authoritative billing calculation for a billing cycle under the Telangana TGSPDCL LT-I Domestic methodology.
 * Retains full internal floating-point precision; display layers round to 2 decimals.
 */
export function calculateCycleBill(
  rawUnits: number,
  dataset: TariffDataset,
  options: BillingOptions
): BillCalculationResult {
  const units = Math.max(0, Number.isFinite(rawUnits) ? rawUnits : 0);
  const tier = selectTierForUnits(units, dataset);

  const slabBreakdown: SlabLineItem[] = [];
  let energyChargesInr = 0;
  let activeSlabRate = tier.slabs[0]?.ratePerUnit ?? 0;

  for (const slab of tier.slabs) {
    const upper = slab.to === null ? Infinity : slab.to;
    const slabUnits = Math.max(0, Math.min(units, upper) - slab.from);
    if (slabUnits > 0 || (units === 0 && slab.from === 0)) {
      const amountInr = slabUnits * slab.ratePerUnit;
      slabBreakdown.push({
        label: slab.label,
        units: slabUnits,
        ratePerUnit: slab.ratePerUnit,
        amountInr,
      });
      energyChargesInr += amountInr;
    }
    if (units > slab.from && (slab.to === null || units <= slab.to)) {
      activeSlabRate = slab.ratePerUnit;
    }
  }

  const fixedChargeRatePerKw =
    tier.highUsageFixedChargeThresholdUnits !== undefined &&
    tier.highUsageFixedChargePerKw !== undefined &&
    units > tier.highUsageFixedChargeThresholdUnits
      ? tier.highUsageFixedChargePerKw
      : tier.fixedChargePerKw;

  const sanctionedKw = Math.max(0.5, Number.isFinite(options.sanctionedLoadKw) ? options.sanctionedLoadKw : 1);
  const fixedChargesInr = fixedChargeRatePerKw * sanctionedKw;
  const customerChargesInr = getCustomerChargeForUnits(units, dataset);

  const electricityDutyInr = units * Math.max(0, dataset.statutoryCharges.electricityDutyPerUnit);
  const fsaChargesInr = units * Math.max(0, options.fsaPerUnit);
  const greenTariffChargesInr = options.greenTariffOptIn
    ? units * Math.max(0, dataset.statutoryCharges.greenTariffPerUnit)
    : 0;
  const trueUpChargesInr = options.includeTrueUpRecovery
    ? Math.max(0, options.trueUpMonthlyHistoricalKwh) * Math.max(0, options.trueUpRatePerUnit)
    : 0;

  const grossTotalInr =
    energyChargesInr +
    fixedChargesInr +
    customerChargesInr +
    electricityDutyInr +
    fsaChargesInr +
    greenTariffChargesInr +
    trueUpChargesInr;

  const maxSubsidyUnits = dataset.subsidies.gruhaJyothi.maxEligibleUnits;
  const gruhaJyothiApplied = options.gruhaJyothiEligible && units <= maxSubsidyUnits;
  const subsidyAmountInr = gruhaJyothiApplied ? grossTotalInr : 0;
  const totalPayableInr = gruhaJyothiApplied ? 0 : grossTotalInr;

  const underlyingMarginalRate =
    activeSlabRate +
    Math.max(0, dataset.statutoryCharges.electricityDutyPerUnit) +
    Math.max(0, options.fsaPerUnit) +
    (options.greenTariffOptIn ? Math.max(0, dataset.statutoryCharges.greenTariffPerUnit) : 0);

  const marginalRatePerUnitInr = gruhaJyothiApplied ? 0 : underlyingMarginalRate;
  const effectiveAverageRateInr = units > 0 ? totalPayableInr / units : marginalRatePerUnitInr;

  const thresholdInfo = getNextThresholdInfo(units, dataset, options.gruhaJyothiEligible);

  return {
    units,
    tierId: tier.id,
    tierLabel: tier.label,
    slabBreakdown,
    energyChargesInr,
    fixedChargeRatePerKw,
    fixedChargesInr,
    customerChargesInr,
    electricityDutyInr,
    fsaChargesInr,
    greenTariffChargesInr,
    trueUpChargesInr,
    grossTotalInr,
    gruhaJyothiApplied,
    subsidyAmountInr,
    totalPayableInr,
    marginalRatePerUnitInr,
    effectiveAverageRateInr,
    ...thresholdInfo,
  };
}

/**
 * Returns the variable consumption-driven energy cost (energy slabs + electricity duty + FSA + green tariff,
 * net of Gruha Jyothi if applied) for a cumulative kWh value in the billing cycle.
 */
export function getVariableEnergyCostInr(bill: BillCalculationResult): number {
  if (bill.gruhaJyothiApplied) return 0;
  return bill.energyChargesInr + bill.electricityDutyInr + bill.fsaChargesInr + bill.greenTariffChargesInr;
}

/**
 * Computes today's incremental energy cost (including any slab-tier repricing jump triggered today)
 * and separates pure today-usage cost from tier repricing delta.
 */
export function calculateTodayEnergyCostDelta(
  cycleTotalKwh: number,
  todayKwh: number,
  dataset: TariffDataset,
  options: BillingOptions
): {
  todayTotalEnergyCostInr: number;
  todayPureUsageCostInr: number;
  repricingDeltaInr: number;
  currentBill: BillCalculationResult;
  priorBill: BillCalculationResult;
} {
  const safeToday = Math.max(0, todayKwh);
  const safeCycle = Math.max(safeToday, cycleTotalKwh);
  const priorUnits = Math.max(0, safeCycle - safeToday);

  const currentBill = calculateCycleBill(safeCycle, dataset, options);
  const priorBill = calculateCycleBill(priorUnits, dataset, options);

  const todayTotalEnergyCostInr =
    safeToday === 0
      ? 0
      : getVariableEnergyCostInr(currentBill) - getVariableEnergyCostInr(priorBill);

  const todayPureUsageCostInr = safeToday * currentBill.marginalRatePerUnitInr;
  const repricingDeltaInr = todayTotalEnergyCostInr - todayPureUsageCostInr;

  return {
    todayTotalEnergyCostInr,
    todayPureUsageCostInr,
    repricingDeltaInr,
    currentBill,
    priorBill,
  };
}

/**
 * Reconciles daily energy cost allocations within a billing cycle so their sum matches
 * the authoritative billing-cycle variable energy charge (even after crossing 100/200 unit repricing thresholds).
 */
export function reconcileCycleDailyAllocations(
  cycleDays: DailyArchiveRecord[],
  todayRecord: DailyArchiveRecord | null,
  authoritativeBill: BillCalculationResult
): {
  allocations: ReconciledDailyAllocation[];
  totalUnreconciledInr: number;
  totalReconciledInr: number;
  totalRepricingDifferenceInr: number;
} {
  const combined = todayRecord ? [...cycleDays, todayRecord] : [...cycleDays];
  const authoritativeEnergyTotal = getVariableEnergyCostInr(authoritativeBill);
  const sumUnits = combined.reduce((acc, d) => acc + Math.max(0, d.totalKwh), 0);
  const totalUnreconciledInr = combined.reduce(
    (acc, d) => acc + Math.max(0, d.marginalEnergyCostInr),
    0
  );

  // If no consumption, return zero allocations
  if (sumUnits <= 0) {
    return {
      allocations: combined.map((d) => ({
        dateIst: d.dateIst,
        kwh: d.totalKwh,
        marginalEnergyCostAtArchiveInr: d.marginalEnergyCostInr,
        reconciledEnergyCostInr: 0,
        repricingAdjustmentInr: -d.marginalEnergyCostInr,
      })),
      totalUnreconciledInr,
      totalReconciledInr: 0,
      totalRepricingDifferenceInr: -totalUnreconciledInr,
    };
  }

  const allocations: ReconciledDailyAllocation[] = combined.map((d) => {
    const share = Math.max(0, d.totalKwh) / sumUnits;
    const reconciledEnergyCostInr = authoritativeEnergyTotal * share;
    const repricingAdjustmentInr = reconciledEnergyCostInr - d.marginalEnergyCostInr;
    return {
      dateIst: d.dateIst,
      kwh: d.totalKwh,
      marginalEnergyCostAtArchiveInr: d.marginalEnergyCostInr,
      reconciledEnergyCostInr,
      repricingAdjustmentInr,
    };
  });

  return {
    allocations,
    totalUnreconciledInr,
    totalReconciledInr: authoritativeEnergyTotal,
    totalRepricingDifferenceInr: authoritativeEnergyTotal - totalUnreconciledInr,
  };
}

/**
 * Projects end-of-cycle units and final estimated bill based on elapsed cycle days.
 */
export function projectBillingCycleEnd(
  cycleUnits: number,
  elapsedDays: number,
  totalDays: number,
  dataset: TariffDataset,
  options: BillingOptions
): {
  projectedUnits: number;
  projectedBill: BillCalculationResult;
} {
  const safeElapsed = Math.max(1, elapsedDays);
  const dailyRunRate = Math.max(0, cycleUnits) / safeElapsed;
  const projectedUnits = dailyRunRate * Math.max(safeElapsed, totalDays);
  const projectedBill = calculateCycleBill(projectedUnits, dataset, options);
  return { projectedUnits, projectedBill };
}
