import type { BillingOptions, ManualTariffOverrides, TariffSourceStatus } from './tariff';

export type SimulationMode = 'realtime' | 'demo';
export type DataSourceMode = 'simulated' | 'hardware_live';
export type DemoSpeedMultiplier = 1 | 60 | 600 | 3600;

export type ApplianceCategory =
  | 'lighting'
  | 'cooling'
  | 'entertainment'
  | 'kitchen'
  | 'computing'
  | 'laundry'
  | 'heating'
  | 'utility'
  | 'custom';

export interface Appliance {
  id: string;
  name: string;
  watts: number;
  isOn: boolean;
  isDefault: boolean;
  category: ApplianceCategory;
  todayKwh: number;
  todayRuntimeMs: number;
  cycleKwh: number;
  cycleRuntimeMs: number;
  lifetimeKwh: number;
}

export interface DailyArchiveRecord {
  dateIst: string;
  totalKwh: number;
  marginalEnergyCostInr: number;
  hourlyKwh: number[];
  applianceKwh: Record<string, number>;
  applianceNames: Record<string, string>;
}

export interface BillingCycleArchiveRecord {
  id: string;
  startDateIst: string;
  endDateIst: string;
  totalKwh: number;
  energyChargesInr: number;
  fixedChargesInr: number;
  customerChargesInr: number;
  electricityDutyInr: number;
  otherChargesInr: number;
  subsidyInr: number;
  totalPayableInr: number;
  tierId: string;
  closedAtSimMs: number;
}

export interface BudgetSettings {
  dailyKwhLimit: number;
  dailySpendLimitInr: number;
  monthlySpendLimitInr: number;
}

export interface SimulationSettings {
  billingCycleStartDay: number;
  billingCycleStartDateIst: string;
  billingCycleEndDateIst: string;
  initialMeterReadingKwh: number;
  billingOptions: BillingOptions;
  budgets: BudgetSettings;
  manualOverrides: ManualTariffOverrides;
  useIllustrativeFallback: boolean;
  tariffVerificationMode: TariffSourceStatus;
}

export interface SimulationState {
  schemaVersion: number;
  mode: SimulationMode;
  isPaused: boolean;
  speedMultiplier: DemoSpeedMultiplier;
  simTimeMs: number;
  lastIntegratedSimMs: number;
  lastRealTickMs: number;
  currentDateIst: string;
  revision: number;
  appliances: Appliance[];
  todayKwh: number;
  todayMarginalEnergyCostInr: number;
  todayHourlyKwh: number[];
  cycleKwh: number;
  lifetimeKwh: number;
  dailyHistory: DailyArchiveRecord[];
  cycleHistory: BillingCycleArchiveRecord[];
  settings: SimulationSettings;
}

export interface MeterReadingPacket {
  deviceId: string;
  timestamp: string;
  voltage: number;
  current: number;
  activePowerW: number;
  powerFactor: number;
  cumulativeKwh: number;
  protocol?: 'rest' | 'mqtt' | 'esp32-ws';
}

export interface HardwareFeedState {
  dataSourceMode: DataSourceMode;
  connected: boolean;
  protocol: 'rest' | 'mqtt';
  endpointUrl: string;
  deviceId: string;
  lastPacket: MeterReadingPacket | null;
  lastReceivedAt: string | null;
  validationError: string | null;
}

export interface BudgetAlert {
  id: string;
  severity: 'amber' | 'red' | 'emerald';
  title: string;
  detail: string;
  metricTag: string;
}
