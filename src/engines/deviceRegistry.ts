import type {
  DeviceMeterRecord,
  PaymentReceiptRecord,
  PaymentTargetScope,
  SimulationState,
} from '../types/meter';
import type { BillCalculationResult, TariffDataset } from '../types/tariff';
import { createDefaultAppliances } from '../store/defaults';
import { calculateCycleBill, calculateTodayEnergyCostDelta } from './tariffEngine';

export interface DeviceBillLookupResult {
  device: DeviceMeterRecord;
  isActiveOnMeter: boolean;
  bill: BillCalculationResult;
  todayCostInr: number;
  dueCycleInr: number;
  dueTodayInr: number;
}

/**
 * Mirrors top-level live simulation fields back into state.devices[activeDeviceId].
 */
export function syncActiveDeviceSnapshot(state: SimulationState): Record<string, DeviceMeterRecord> {
  const existing = state.devices[state.activeDeviceId];
  const updatedRecord: DeviceMeterRecord = {
    deviceId: state.activeDeviceId,
    label: existing?.label ?? 'Primary Meter',
    location: existing?.location ?? 'Hyderabad · LT-I Domestic',
    linkedServiceNo: existing?.linkedServiceNo ?? state.settings.paymentConfig.serviceNumber,
    appliances: state.appliances.map((a) => ({ ...a })),
    todayKwh: state.todayKwh,
    todayMarginalEnergyCostInr: state.todayMarginalEnergyCostInr,
    todayHourlyKwh: [...state.todayHourlyKwh],
    cycleKwh: state.cycleKwh,
    lifetimeKwh: state.lifetimeKwh,
    paidCycleInr: state.paidCycleInr,
    paidTodayInr: state.paidTodayInr,
    dailyHistory: [...state.dailyHistory],
    cycleHistory: [...state.cycleHistory],
  };

  return {
    ...state.devices,
    [state.activeDeviceId]: updatedRecord,
  };
}

/**
 * Switches the active Smart Meter unit on the display to another registered Device ID.
 */
export function switchActiveDevice(state: SimulationState, targetDeviceId: string): SimulationState {
  const normalizedId = targetDeviceId.trim().toUpperCase();
  const syncedDevices = syncActiveDeviceSnapshot(state);
  const target = syncedDevices[normalizedId];
  if (!target || normalizedId === state.activeDeviceId) {
    return { ...state, devices: syncedDevices };
  }

  return {
    ...state,
    activeDeviceId: target.deviceId,
    devices: syncedDevices,
    appliances: target.appliances.map((a) => ({ ...a })),
    todayKwh: target.todayKwh,
    todayMarginalEnergyCostInr: target.todayMarginalEnergyCostInr,
    todayHourlyKwh: [...target.todayHourlyKwh],
    cycleKwh: target.cycleKwh,
    lifetimeKwh: target.lifetimeKwh,
    paidCycleInr: target.paidCycleInr,
    paidTodayInr: target.paidTodayInr,
    dailyHistory: [...target.dailyHistory],
    cycleHistory: [...target.cycleHistory],
    settings: {
      ...state.settings,
      paymentConfig: {
        ...state.settings.paymentConfig,
        serviceNumber: target.linkedServiceNo,
      },
    },
  };
}

/**
 * Registers a brand-new unique Smart Meter Device ID into the registry.
 */
export function registerNewDevice(
  state: SimulationState,
  params: {
    deviceId: string;
    label: string;
    location?: string;
    initialCycleKwh?: number;
  }
): { ok: boolean; error?: string; state: SimulationState } {
  const cleanId = params.deviceId.trim().toUpperCase();
  if (!/^[A-Z0-9-]{4,24}$/.test(cleanId)) {
    return {
      ok: false,
      error: 'Device ID must be 4–24 characters using letters, numbers, or hyphens (e.g. PWR-HYD-1004).',
      state,
    };
  }

  const syncedDevices = syncActiveDeviceSnapshot(state);
  if (syncedDevices[cleanId]) {
    return {
      ok: false,
      error: `Device ID "${cleanId}" is already registered.`,
      state,
    };
  }

  const safeCycle = Math.max(0, Number.isFinite(params.initialCycleKwh) ? Number(params.initialCycleKwh) : 0);
  const nextDevice: DeviceMeterRecord = {
    deviceId: cleanId,
    label: params.label.trim() || `Smart Meter ${cleanId}`,
    location: params.location?.trim() || 'Hyderabad · LT-I Domestic',
    linkedServiceNo: `TGSPDCL-${cleanId}`,
    appliances: createDefaultAppliances(),
    todayKwh: 0,
    todayMarginalEnergyCostInr: 0,
    todayHourlyKwh: Array<number>(24).fill(0),
    cycleKwh: safeCycle,
    lifetimeKwh: safeCycle,
    paidCycleInr: 0,
    paidTodayInr: 0,
    dailyHistory: [],
    cycleHistory: [],
  };

  return {
    ok: true,
    state: {
      ...state,
      devices: {
        ...syncedDevices,
        [cleanId]: nextDevice,
      },
    },
  };
}

/**
 * PhonePe-style lookup by Unique Device Number: returns live units, slab, and balance due
 * directly from the device's telemetry without needing paper meter-reader bills.
 */
export function lookupDeviceBill(
  state: SimulationState,
  rawQuery: string,
  dataset: TariffDataset
): DeviceBillLookupResult | null {
  const key = rawQuery.trim().toUpperCase();
  if (!key) return null;

  const syncedDevices = syncActiveDeviceSnapshot(state);
  const device = syncedDevices[key];
  if (!device) return null;

  const isActiveOnMeter = device.deviceId === state.activeDeviceId;
  const cycleUnits = isActiveOnMeter ? state.cycleKwh : device.cycleKwh;
  const todayUnits = isActiveOnMeter ? state.todayKwh : device.todayKwh;
  const paidCycle = isActiveOnMeter ? state.paidCycleInr : device.paidCycleInr;
  const paidToday = isActiveOnMeter ? state.paidTodayInr : device.paidTodayInr;

  const todayDelta = calculateTodayEnergyCostDelta(
    cycleUnits,
    todayUnits,
    dataset,
    state.settings.billingOptions
  );
  const bill =
    todayUnits > 0
      ? todayDelta.currentBill
      : calculateCycleBill(cycleUnits, dataset, state.settings.billingOptions);

  return {
    device,
    isActiveOnMeter,
    bill,
    todayCostInr: todayDelta.todayTotalEnergyCostInr,
    dueCycleInr: Math.max(0, bill.totalPayableInr - paidCycle),
    dueTodayInr: Math.max(0, todayDelta.todayTotalEnergyCostInr - paidToday),
  };
}

/**
 * Applies a simulated/direct payment to any target registered Device ID.
 */
export function applyPaymentToDevice(
  state: SimulationState,
  params: {
    targetDeviceId: string;
    scope: PaymentTargetScope;
    receipt: PaymentReceiptRecord;
  }
): SimulationState {
  const cleanId = params.targetDeviceId.trim().toUpperCase();
  const syncedDevices = syncActiveDeviceSnapshot(state);
  const target = syncedDevices[cleanId];
  if (!target) return state;

  const updatedDevice: DeviceMeterRecord = {
    ...target,
    paidCycleInr: target.paidCycleInr + params.receipt.amountInr,
    paidTodayInr:
      params.scope === 'today' ? target.paidTodayInr + params.receipt.amountInr : target.paidTodayInr,
  };

  const nextDevices = {
    ...syncedDevices,
    [cleanId]: updatedDevice,
  };

  const isTargetActive = cleanId === state.activeDeviceId;
  return {
    ...state,
    devices: nextDevices,
    paidCycleInr: isTargetActive ? updatedDevice.paidCycleInr : state.paidCycleInr,
    paidTodayInr: isTargetActive ? updatedDevice.paidTodayInr : state.paidTodayInr,
    paymentHistory: [params.receipt, ...(state.paymentHistory ?? [])].slice(0, 50),
  };
}
