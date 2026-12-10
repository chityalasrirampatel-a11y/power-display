import type { Appliance, DailyArchiveRecord, SimulationState } from '../types/meter';
import type { TariffDataset } from '../types/tariff';
import {
  calculateCycleBill,
  calculateTodayEnergyCostDelta,
  getVariableEnergyCostInr,
} from './tariffEngine';
import {
  MS_PER_HOUR,
  computeBillingCycleRange,
  getIstDateString,
  getIstHour,
  getNextIstHourMs,
  getNextIstMidnightMs,
} from './timeEngine';
import { syncActiveDeviceSnapshot } from './deviceRegistry';

/**
 * Computes total instantaneous household load in Watts across all active (ON) appliances.
 */
export function calculateInstantaneousLoadW(appliances: Appliance[]): number {
  return appliances.reduce((sum, app) => (app.isOn && app.watts > 0 ? sum + app.watts : sum), 0);
}

/**
 * Computes energy (kWh) = (watts / 1000) * (elapsedMs / 3_600_000), retaining full precision.
 */
export function computeIntervalEnergyKwh(watts: number, elapsedMs: number): number {
  if (watts <= 0 || elapsedMs <= 0) return 0;
  return (watts / 1000) * (elapsedMs / MS_PER_HOUR);
}

function buildDailyArchiveRecord(
  dateIst: string,
  todayKwh: number,
  marginalEnergyCostInr: number,
  hourlyKwh: number[],
  appliances: Appliance[]
): DailyArchiveRecord {
  const applianceKwh: Record<string, number> = {};
  const applianceNames: Record<string, string> = {};
  for (const app of appliances) {
    applianceKwh[app.id] = app.todayKwh;
    applianceNames[app.id] = app.name;
  }
  return {
    dateIst,
    totalKwh: todayKwh,
    marginalEnergyCostInr,
    hourlyKwh: [...hourlyKwh],
    applianceKwh,
    applianceNames,
  };
}

/**
 * Integrates simulation energy from state.lastIntegratedSimMs up to targetSimMs.
 * Accurately splits intervals across IST hourly boundaries and midnight (00:00 IST) rollovers,
 * archiving daily consumption/cost and rolling over billing cycles when endDateIst is crossed.
 */
export function integrateSimulationTo(
  state: SimulationState,
  targetSimMs: number,
  dataset: TariffDataset,
  realTickMs: number = Date.now()
): SimulationState {
  if (state.isPaused || targetSimMs <= state.lastIntegratedSimMs) {
    return {
      ...state,
      lastRealTickMs: realTickMs,
    };
  }

  let cursor = state.lastIntegratedSimMs;
  const appliances = state.appliances.map((a) => ({ ...a }));
  const dailyHistory = [...state.dailyHistory];
  const cycleHistory = [...state.cycleHistory];
  let todayHourlyKwh = [...state.todayHourlyKwh];
  let todayKwh = state.todayKwh;
  let cycleKwh = state.cycleKwh;
  let lifetimeKwh = state.lifetimeKwh;
  let paidCycleInr = state.paidCycleInr ?? 0;
  let paidTodayInr = state.paidTodayInr ?? 0;
  let currentDateIst = state.currentDateIst;
  let settings = { ...state.settings };
  let dayStartCycleKwh = Math.max(0, cycleKwh - todayKwh);

  while (cursor < targetSimMs) {
    const nextHourMs = getNextIstHourMs(cursor);
    const nextMidnightMs = getNextIstMidnightMs(cursor);
    const segmentEnd = Math.min(targetSimMs, nextHourMs, nextMidnightMs);
    const dtMs = segmentEnd - cursor;

    if (dtMs > 0) {
      const hourIst = getIstHour(cursor);
      for (const app of appliances) {
        if (app.isOn && app.watts > 0) {
          const deltaKwh = computeIntervalEnergyKwh(app.watts, dtMs);
          app.todayKwh += deltaKwh;
          app.todayRuntimeMs += dtMs;
          app.cycleKwh += deltaKwh;
          app.cycleRuntimeMs += dtMs;
          app.lifetimeKwh += deltaKwh;
          todayKwh += deltaKwh;
          cycleKwh += deltaKwh;
          lifetimeKwh += deltaKwh;
          todayHourlyKwh[hourIst] += deltaKwh;
        }
      }
    }

    if (segmentEnd === nextMidnightMs) {
      // Midnight IST rollover: archive completed day and reset only today's counters
      const endBill = calculateCycleBill(cycleKwh, dataset, settings.billingOptions);
      const startBill = calculateCycleBill(dayStartCycleKwh, dataset, settings.billingOptions);
      const dayCostInr =
        todayKwh === 0 ? 0 : getVariableEnergyCostInr(endBill) - getVariableEnergyCostInr(startBill);

      dailyHistory.push(
        buildDailyArchiveRecord(currentDateIst, todayKwh, dayCostInr, todayHourlyKwh, appliances)
      );

      // Keep up to 365 days of archive to keep storage bounded
      if (dailyHistory.length > 365) {
        dailyHistory.splice(0, dailyHistory.length - 365);
      }

      todayKwh = 0;
      paidTodayInr = 0;
      todayHourlyKwh = Array<number>(24).fill(0);
      for (const app of appliances) {
        app.todayKwh = 0;
        app.todayRuntimeMs = 0;
      }

      const nextDateIst = getIstDateString(segmentEnd);
      currentDateIst = nextDateIst;

      if (nextDateIst > settings.billingCycleEndDateIst) {
        // Billing cycle boundary crossed: archive completed billing cycle & reset cycle counters
        const finalCycleBill = calculateCycleBill(cycleKwh, dataset, settings.billingOptions);
        cycleHistory.push({
          id: `${settings.billingCycleStartDateIst}_${settings.billingCycleEndDateIst}`,
          startDateIst: settings.billingCycleStartDateIst,
          endDateIst: settings.billingCycleEndDateIst,
          totalKwh: cycleKwh,
          energyChargesInr: finalCycleBill.energyChargesInr,
          fixedChargesInr: finalCycleBill.fixedChargesInr,
          customerChargesInr: finalCycleBill.customerChargesInr,
          electricityDutyInr: finalCycleBill.electricityDutyInr,
          otherChargesInr:
            finalCycleBill.fsaChargesInr +
            finalCycleBill.greenTariffChargesInr +
            finalCycleBill.trueUpChargesInr,
          subsidyInr: finalCycleBill.subsidyAmountInr,
          totalPayableInr: finalCycleBill.totalPayableInr,
          tierId: finalCycleBill.tierId,
          closedAtSimMs: segmentEnd,
        });

        const nextRange = computeBillingCycleRange(nextDateIst, settings.billingCycleStartDay);
        settings = {
          ...settings,
          billingCycleStartDateIst: nextRange.startDateIst,
          billingCycleEndDateIst: nextRange.endDateIst,
        };
        cycleKwh = 0;
        paidCycleInr = 0;
        for (const app of appliances) {
          app.cycleKwh = 0;
          app.cycleRuntimeMs = 0;
        }
      }

      dayStartCycleKwh = cycleKwh;
    }

    cursor = segmentEnd;
  }

  const todayCostInfo = calculateTodayEnergyCostDelta(
    cycleKwh,
    todayKwh,
    dataset,
    settings.billingOptions
  );

  const nextState: SimulationState = {
    ...state,
    simTimeMs: targetSimMs,
    lastIntegratedSimMs: targetSimMs,
    lastRealTickMs: realTickMs,
    currentDateIst,
    revision: state.revision + 1,
    appliances,
    todayKwh,
    todayMarginalEnergyCostInr: todayCostInfo.todayTotalEnergyCostInr,
    todayHourlyKwh,
    cycleKwh,
    lifetimeKwh,
    paidCycleInr,
    paidTodayInr,
    dailyHistory,
    cycleHistory,
    settings,
  };

  return {
    ...nextState,
    devices: syncActiveDeviceSnapshot(nextState),
  };
}
