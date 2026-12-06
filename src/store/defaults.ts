import type { Appliance, SimulationMode, SimulationSettings, SimulationState } from '../types/meter';
import { OFFICIAL_TGSPDCL_DATASET, createDefaultManualOverrides } from '../engines/tariffEngine';
import { computeBillingCycleRange, getIstDateString } from '../engines/timeEngine';

export function createDefaultAppliances(): Appliance[] {
  const catalog: Array<Pick<Appliance, 'id' | 'name' | 'watts' | 'category' | 'isOn'>> = [
    { id: 'led-light', name: 'LED light', watts: 10, category: 'lighting', isOn: true },
    { id: 'ceiling-fan', name: 'Ceiling fan', watts: 75, category: 'cooling', isOn: true },
    { id: 'television', name: 'Television', watts: 100, category: 'entertainment', isOn: false },
    { id: 'refrigerator', name: 'Refrigerator', watts: 150, category: 'kitchen', isOn: true },
    { id: 'laptop', name: 'Laptop', watts: 65, category: 'computing', isOn: false },
    { id: 'washing-machine', name: 'Washing machine', watts: 500, category: 'laundry', isOn: false },
    { id: 'air-conditioner', name: 'Air conditioner', watts: 1500, category: 'cooling', isOn: false },
    { id: 'water-heater', name: 'Water heater', watts: 2000, category: 'heating', isOn: false },
    { id: 'water-motor', name: 'Water motor', watts: 750, category: 'utility', isOn: false },
    { id: 'electric-iron', name: 'Electric iron', watts: 1000, category: 'utility', isOn: false },
  ];

  return catalog.map((item) => ({
    ...item,
    isDefault: true,
    todayKwh: 0,
    todayRuntimeMs: 0,
    cycleKwh: 0,
    cycleRuntimeMs: 0,
    lifetimeKwh: 0,
  }));
}

export function createDefaultSettings(anchorDateIst: string): SimulationSettings {
  const cycleStartDay = 1;
  const range = computeBillingCycleRange(anchorDateIst, cycleStartDay);
  return {
    billingCycleStartDay: cycleStartDay,
    billingCycleStartDateIst: range.startDateIst,
    billingCycleEndDateIst: range.endDateIst,
    initialMeterReadingKwh: 0,
    billingOptions: {
      sanctionedLoadKw: 2,
      gruhaJyothiEligible: false,
      greenTariffOptIn: false,
      fsaPerUnit: OFFICIAL_TGSPDCL_DATASET.statutoryCharges.defaultFsaPerUnit,
      includeTrueUpRecovery: false,
      trueUpMonthlyHistoricalKwh: 150,
      trueUpRatePerUnit: OFFICIAL_TGSPDCL_DATASET.statutoryCharges.trueUpRateMonth1PerUnit,
    },
    budgets: {
      dailyKwhLimit: 12,
      dailySpendLimitInr: 75,
      monthlySpendLimitInr: 1800,
    },
    manualOverrides: createDefaultManualOverrides(OFFICIAL_TGSPDCL_DATASET),
    useIllustrativeFallback: false,
    tariffVerificationMode: 'offline_cached',
    paymentConfig: {
      serviceNumber: 'TGSPDCL-104298731',
      consumerName: 'Hyderabad Household (LT-I)',
      payeeUpiId: '',
      payeeName: 'Smart Meter Billing',
      defaultScope: 'cycle',
    },
  };
}

export function createInitialSimulationState(
  mode: SimulationMode,
  nowMs: number = Date.now(),
  speedMultiplier: 1 | 60 | 600 | 3600 = mode === 'demo' ? 60 : 1
): SimulationState {
  const currentDateIst = getIstDateString(nowMs);
  return {
    schemaVersion: 1,
    mode,
    isPaused: false,
    speedMultiplier,
    simTimeMs: nowMs,
    lastIntegratedSimMs: nowMs,
    lastRealTickMs: nowMs,
    currentDateIst,
    revision: 0,
    appliances: createDefaultAppliances(),
    todayKwh: 0,
    todayMarginalEnergyCostInr: 0,
    todayHourlyKwh: Array<number>(24).fill(0),
    cycleKwh: 0,
    lifetimeKwh: 0,
    paidCycleInr: 0,
    paidTodayInr: 0,
    paymentHistory: [],
    dailyHistory: [],
    cycleHistory: [],
    settings: createDefaultSettings(currentDateIst),
  };
}
