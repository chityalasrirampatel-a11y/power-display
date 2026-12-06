export type TariffSourceStatus =
  | 'verified_live'
  | 'offline_cached'
  | 'manual_override'
  | 'illustrative_fallback';

export interface TariffSlab {
  from: number;
  to: number | null;
  ratePerUnit: number;
  label: string;
}

export interface TariffTier {
  id: string;
  label: string;
  minUnitsExclusive: number;
  maxUnitsInclusive: number | null;
  fixedChargePerKw: number;
  highUsageFixedChargeThresholdUnits?: number;
  highUsageFixedChargePerKw?: number;
  slabs: TariffSlab[];
}

export interface CustomerChargeBracket {
  from: number;
  to: number | null;
  chargeInr: number;
  label: string;
}

export interface TariffDataset {
  datasetVersion: string;
  utility: {
    code: string;
    name: string;
    region: string;
    currency: string;
    category: string;
    regulator: string;
  };
  effectiveFrom: string;
  effectiveTo: string;
  financialYear: string;
  verifiedAt: string;
  sourceMetadata: {
    primaryScheduleUrl: string;
    tgercScheduleIndexUrl: string;
    tgercOrdersIndexUrl: string;
    tgspdclScheduleApiUrl: string;
    tgspdclSchedulePdfUrl: string;
    tgspdclLegacyPdfNote: string;
    orderReference: string;
    subsidyOrderReference: string;
    trueUpOrderReference: string;
  };
  methodology: {
    pricingModel: 'telangana_tier_repricing_telescopic';
    description: string;
    todApplicableToDomestic: boolean;
    minimumChargeInr: number;
  };
  tiers: TariffTier[];
  customerChargeBrackets: CustomerChargeBracket[];
  statutoryCharges: {
    electricityDutyPerUnit: number;
    electricityDutyBasis: string;
    defaultFsaPerUnit: number;
    greenTariffPerUnit: number;
    trueUpRateMonth1PerUnit: number;
    trueUpRateSubsequentPerUnit: number;
  };
  subsidies: {
    gruhaJyothi: {
      name: string;
      maxEligibleUnits: number;
      eligibleByDefault: boolean;
      eligibilityNote: string;
    };
  };
}

export interface TariffVerificationState {
  status: TariffSourceStatus;
  lastCheckedAt: string | null;
  lastVerifiedAt: string | null;
  activeDatasetVersion: string;
  latestUpstreamYear: string | null;
  latestUpstreamDescription: string | null;
  message: string;
}

export interface ManualTariffOverrides {
  enabled: boolean;
  tierARate0To50: number;
  tierARate51To100: number;
  tierBRate0To100: number;
  tierBRate101To200: number;
  tierCRate0To200: number;
  tierCRate201To300: number;
  tierCRate301To400: number;
  tierCRate401To800: number;
  tierCRateAbove800: number;
  fixedChargePerKwUpTo800: number;
  fixedChargePerKwAbove800: number;
  electricityDutyPerUnit: number;
}

export interface BillingOptions {
  sanctionedLoadKw: number;
  gruhaJyothiEligible: boolean;
  greenTariffOptIn: boolean;
  fsaPerUnit: number;
  includeTrueUpRecovery: boolean;
  trueUpMonthlyHistoricalKwh: number;
  trueUpRatePerUnit: number;
}

export interface SlabLineItem {
  label: string;
  units: number;
  ratePerUnit: number;
  amountInr: number;
}

export interface BillCalculationResult {
  units: number;
  tierId: string;
  tierLabel: string;
  slabBreakdown: SlabLineItem[];
  energyChargesInr: number;
  fixedChargeRatePerKw: number;
  fixedChargesInr: number;
  customerChargesInr: number;
  electricityDutyInr: number;
  fsaChargesInr: number;
  greenTariffChargesInr: number;
  trueUpChargesInr: number;
  grossTotalInr: number;
  gruhaJyothiApplied: boolean;
  subsidyAmountInr: number;
  totalPayableInr: number;
  marginalRatePerUnitInr: number;
  effectiveAverageRateInr: number;
  nextThresholdUnits: number | null;
  nextThresholdLabel: string | null;
  unitsToNextThreshold: number | null;
}

export interface ReconciledDailyAllocation {
  dateIst: string;
  kwh: number;
  marginalEnergyCostAtArchiveInr: number;
  reconciledEnergyCostInr: number;
  repricingAdjustmentInr: number;
}
