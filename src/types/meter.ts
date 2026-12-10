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

export type PaymentTargetScope = 'cycle' | 'today';
export type PaymentMethodMode = 'upi_qr' | 'bbps_discom';

export interface PaymentConfig {
  serviceNumber: string;
  consumerName: string;
  payeeUpiId: string;
  payeeName: string;
  defaultScope: PaymentTargetScope;
}

export interface PaymentReceiptRecord {
  id: string;
  timestampIso: string;
  deviceId: string;
  scope: PaymentTargetScope;
  method: PaymentMethodMode;
  amountInr: number;
  unitsAtPaymentKwh: number;
  tierId: string;
  serviceNumber: string;
  isSimulatedDemo: boolean;
}

export interface DeviceMeterRecord {
  deviceId: string;
  label: string;
  location: string;
  linkedServiceNo: string;
  appliances: Appliance[];
  todayKwh: number;
  todayMarginalEnergyCostInr: number;
  todayHourlyKwh: number[];
  cycleKwh: number;
  lifetimeKwh: number;
  paidCycleInr: number;
  paidTodayInr: number;
  dailyHistory: DailyArchiveRecord[];
  cycleHistory: BillingCycleArchiveRecord[];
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
  paymentConfig: PaymentConfig;
}

export interface SimulationState {
  schemaVersion: number;
  mode: SimulationMode;
  activeDeviceId: string;
  devices: Record<string, DeviceMeterRecord>;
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
  paidCycleInr: number;
  paidTodayInr: number;
  paymentHistory: PaymentReceiptRecord[];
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
