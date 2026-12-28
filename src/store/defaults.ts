import type {
  Appliance,
  DeviceMeterRecord,
  SimulationMode,
  SimulationSettings,
  SimulationState,
} from '../types/meter';
import { SAMPLE_HOMES } from '../data/sampleHomes';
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

export function createDefaultDevices(): Record<string, DeviceMeterRecord> {
  const dev1Appliances = createDefaultAppliances();
  const dev2Appliances = createDefaultAppliances().map((a) =>
    a.id === 'air-conditioner'
      ? { ...a, isOn: true, todayKwh: 3.2, cycleKwh: 88.4, lifetimeKwh: 88.4 }
      : a.id === 'refrigerator'
        ? { ...a, isOn: true, todayKwh: 1.4, cycleKwh: 36.0, lifetimeKwh: 36.0 }
        : a.id === 'ceiling-fan'
          ? { ...a, isOn: true, todayKwh: 0.6, cycleKwh: 18.0, lifetimeKwh: 18.0 }
          : { ...a, isOn: false }
  );
  const dev3Appliances = createDefaultAppliances().map((a) =>
    a.id === 'water-heater'
      ? { ...a, isOn: true, todayKwh: 4.0, cycleKwh: 96.0, lifetimeKwh: 96.0 }
      : a.id === 'air-conditioner'
        ? { ...a, isOn: true, todayKwh: 5.5, cycleKwh: 112.8, lifetimeKwh: 112.8 }
        : a.id === 'water-motor'
          ? { ...a, isOn: false, todayKwh: 1.1, cycleKwh: 27.0, lifetimeKwh: 27.0 }
          : { ...a, isOn: false }
  );

  const devices: Record<string, DeviceMeterRecord> = {
    'PWR-HYD-1001': {
      deviceId: 'PWR-HYD-1001',
      label: 'Home Main Meter (Ground Floor)',
      location: 'Hyderabad · LT-I Domestic',
      linkedServiceNo: 'TGSPDCL-104298731',
      appliances: dev1Appliances,
      todayKwh: 0,
      todayMarginalEnergyCostInr: 0,
      todayHourlyKwh: Array<number>(24).fill(0),
      cycleKwh: 0,
      lifetimeKwh: 0,
      paidCycleInr: 0,
      paidTodayInr: 0,
      dailyHistory: [],
      cycleHistory: [],
    },
    'PWR-HYD-1002': {
      deviceId: 'PWR-HYD-1002',
      label: 'First Floor Rental Meter',
      location: 'Hyderabad · LT-I Sub-Meter',
      linkedServiceNo: 'TGSPDCL-104298732',
      appliances: dev2Appliances,
      todayKwh: 5.2,
      todayMarginalEnergyCostInr: 25.27,
      todayHourlyKwh: Array<number>(24).fill(0),
      cycleKwh: 142.4,
      lifetimeKwh: 142.4,
      paidCycleInr: 0,
      paidTodayInr: 0,
      dailyHistory: [],
      cycleHistory: [],
    },
    'PWR-HYD-1003': {
      deviceId: 'PWR-HYD-1003',
      label: 'Studio / Hostel Unit 3',
      location: 'Hyderabad · LT-I Sub-Meter',
      linkedServiceNo: 'TGSPDCL-104298733',
      appliances: dev3Appliances,
      todayKwh: 10.6,
      todayMarginalEnergyCostInr: 82.26,
      todayHourlyKwh: Array<number>(24).fill(0),
      cycleKwh: 235.8,
      lifetimeKwh: 235.8,
      paidCycleInr: 0,
      paidTodayInr: 0,
      dailyHistory: [],
      cycleHistory: [],
    },
  };

  // The other sample homes start from the same units as the bill lookup page.
  for (const home of SAMPLE_HOMES) {
    if (devices[home.meterId]) continue;
    devices[home.meterId] = {
      deviceId: home.meterId,
      label: home.label,
      location: `${home.area} · Sample home`,
      linkedServiceNo: `SAMPLE-${home.meterId}`,
      appliances: createDefaultAppliances(),
      todayKwh: 0,
      todayMarginalEnergyCostInr: 0,
      todayHourlyKwh: Array<number>(24).fill(0),
      cycleKwh: home.unitsThisCycle,
      lifetimeKwh: home.meterReadingKwh,
      paidCycleInr: 0,
      paidTodayInr: 0,
      dailyHistory: [],
      cycleHistory: [],
    };
  }
  return devices;
}

export function createInitialSimulationState(
  mode: SimulationMode,
  nowMs: number = Date.now(),
  speedMultiplier: 1 | 60 | 600 | 3600 = mode === 'demo' ? 60 : 1
): SimulationState {
  const currentDateIst = getIstDateString(nowMs);
  const devices = createDefaultDevices();
  const primary = devices['PWR-HYD-1001'];
  return {
    schemaVersion: 1,
    mode,
    activeDeviceId: primary.deviceId,
    devices,
    isPaused: false,
    speedMultiplier,
    simTimeMs: nowMs,
    lastIntegratedSimMs: nowMs,
    lastRealTickMs: nowMs,
    currentDateIst,
    revision: 0,
    appliances: primary.appliances.map((a) => ({ ...a })),
    todayKwh: primary.todayKwh,
    todayMarginalEnergyCostInr: primary.todayMarginalEnergyCostInr,
    todayHourlyKwh: [...primary.todayHourlyKwh],
    cycleKwh: primary.cycleKwh,
    lifetimeKwh: primary.lifetimeKwh,
    paidCycleInr: primary.paidCycleInr,
    paidTodayInr: primary.paidTodayInr,
    paymentHistory: [],
    dailyHistory: [...primary.dailyHistory],
    cycleHistory: [...primary.cycleHistory],
    settings: createDefaultSettings(currentDateIst),
  };
}
