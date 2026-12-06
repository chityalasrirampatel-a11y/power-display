import type { Appliance, BudgetAlert, BudgetSettings } from '../types/meter';
import type { BillCalculationResult } from '../types/tariff';

export interface ApplianceEnergyInsight {
  highestAppliance: Appliance | null;
  topSharePercent: number;
  suggestions: string[];
}

export function evaluateBudgetAndTariffAlerts(params: {
  todayKwh: number;
  todayCostInr: number;
  currentBill: BillCalculationResult;
  projectedBill: BillCalculationResult;
  budgets: BudgetSettings;
  sanctionedLoadKw: number;
  instantLoadW: number;
}): BudgetAlert[] {
  const alerts: BudgetAlert[] = [];
  const {
    todayKwh,
    todayCostInr,
    currentBill,
    projectedBill,
    budgets,
    sanctionedLoadKw,
    instantLoadW,
  } = params;

  // 1. Daily units budget (80% / 100%)
  if (budgets.dailyKwhLimit > 0) {
    const pct = (todayKwh / budgets.dailyKwhLimit) * 100;
    if (pct >= 100) {
      alerts.push({
        id: 'daily-kwh-100',
        severity: 'red',
        title: 'Daily unit budget exceeded',
        detail: `${todayKwh.toFixed(2)} kWh used today vs ${budgets.dailyKwhLimit.toFixed(1)} kWh limit (${pct.toFixed(0)}%).`,
        metricTag: `${pct.toFixed(0)}%`,
      });
    } else if (pct >= 80) {
      alerts.push({
        id: 'daily-kwh-80',
        severity: 'amber',
        title: 'Approaching daily unit budget',
        detail: `${todayKwh.toFixed(2)} kWh used today (${pct.toFixed(0)}% of ${budgets.dailyKwhLimit.toFixed(1)} kWh limit).`,
        metricTag: `${pct.toFixed(0)}%`,
      });
    }
  }

  // 2. Daily spend budget (80% / 100%)
  if (budgets.dailySpendLimitInr > 0) {
    const pct = (todayCostInr / budgets.dailySpendLimitInr) * 100;
    if (pct >= 100) {
      alerts.push({
        id: 'daily-spend-100',
        severity: 'red',
        title: 'Daily spending limit exceeded',
        detail: `Today's estimated energy cost Rs ${todayCostInr.toFixed(2)} exceeded Rs ${budgets.dailySpendLimitInr.toFixed(0)}.`,
        metricTag: `${pct.toFixed(0)}%`,
      });
    } else if (pct >= 80) {
      alerts.push({
        id: 'daily-spend-80',
        severity: 'amber',
        title: 'Approaching daily spend limit',
        detail: `Today's cost is Rs ${todayCostInr.toFixed(2)} (${pct.toFixed(0)}% of Rs ${budgets.dailySpendLimitInr.toFixed(0)} target).`,
        metricTag: `${pct.toFixed(0)}%`,
      });
    }
  }

  // 3. Monthly spend budget (actual + projected overrun)
  if (budgets.monthlySpendLimitInr > 0) {
    const pct = (currentBill.totalPayableInr / budgets.monthlySpendLimitInr) * 100;
    if (pct >= 100) {
      alerts.push({
        id: 'monthly-spend-100',
        severity: 'red',
        title: 'Monthly cycle budget exceeded',
        detail: `Cycle estimate Rs ${currentBill.totalPayableInr.toFixed(2)} exceeded Rs ${budgets.monthlySpendLimitInr.toFixed(0)} budget.`,
        metricTag: `${pct.toFixed(0)}%`,
      });
    } else if (pct >= 80) {
      alerts.push({
        id: 'monthly-spend-80',
        severity: 'amber',
        title: 'Approaching monthly cycle budget',
        detail: `Cycle estimate is at ${pct.toFixed(0)}% of your Rs ${budgets.monthlySpendLimitInr.toFixed(0)} monthly limit.`,
        metricTag: `${pct.toFixed(0)}%`,
      });
    } else if (projectedBill.totalPayableInr > budgets.monthlySpendLimitInr) {
      alerts.push({
        id: 'monthly-overrun-projected',
        severity: 'amber',
        title: 'Projected monthly budget overrun',
        detail: `At current daily usage, final cycle bill projects to Rs ${projectedBill.totalPayableInr.toFixed(0)} vs Rs ${budgets.monthlySpendLimitInr.toFixed(0)} limit.`,
        metricTag: 'Projected',
      });
    }
  }

  // 4. Tariff category transition proximity (within 15 units of a major threshold)
  if (
    currentBill.nextThresholdUnits !== null &&
    currentBill.unitsToNextThreshold !== null &&
    currentBill.unitsToNextThreshold <= 15
  ) {
    alerts.push({
      id: `tariff-threshold-${currentBill.nextThresholdUnits}`,
      severity: 'amber',
      title: `Near ${currentBill.nextThresholdUnits}-unit tariff boundary`,
      detail: `${currentBill.unitsToNextThreshold.toFixed(2)} kWh remaining before ${currentBill.nextThresholdLabel}.`,
      metricTag: `${currentBill.nextThresholdUnits} u`,
    });
  }

  // 5. Instantaneous load vs sanctioned load advisory
  if (instantLoadW > sanctionedLoadKw * 1000) {
    alerts.push({
      id: 'load-above-sanctioned',
      severity: 'amber',
      title: 'Load exceeds sanctioned capacity',
      detail: `Drawing ${(instantLoadW / 1000).toFixed(2)} kW against ${sanctionedLoadKw.toFixed(1)} kW sanctioned load.`,
      metricTag: `${(instantLoadW / 1000).toFixed(2)} kW`,
    });
  }

  return alerts;
}

export function generateApplianceInsights(
  appliances: Appliance[],
  currentBill: BillCalculationResult
): ApplianceEnergyInsight {
  const sorted = [...appliances].sort((a, b) => b.cycleKwh - a.cycleKwh);
  const highest = sorted[0] && sorted[0].cycleKwh > 0 ? sorted[0] : null;
  const totalCycle = appliances.reduce((s, a) => s + a.cycleKwh, 0);
  const topSharePercent =
    highest && totalCycle > 0 ? (highest.cycleKwh / totalCycle) * 100 : 0;

  const suggestions: string[] = [];

  if (highest) {
    suggestions.push(
      `${highest.name} is your top consumer (${highest.cycleKwh.toFixed(2)} kWh, ${topSharePercent.toFixed(0)}% of cycle usage).`
    );
  }

  const ac = appliances.find((a) => a.name.toLowerCase().includes('air conditioner'));
  if (ac && (ac.isOn || ac.cycleKwh > 1)) {
    suggestions.push(
      'Raising AC setpoint from 20°C to 24–25°C with a ceiling fan (75 W) typically trims AC energy draw by 18–25%.'
    );
  }

  const geyser = appliances.find((a) => a.name.toLowerCase().includes('water heater'));
  if (geyser && (geyser.isOn || geyser.cycleKwh > 0.5)) {
    suggestions.push(
      `Water heater (${geyser.watts} W) adds ${(geyser.watts / 1000).toFixed(1)} kWh/hr; switching off immediately after heating prevents standby thermal re-cycles.`
    );
  }

  if (currentBill.unitsToNextThreshold !== null && currentBill.nextThresholdUnits !== null) {
    if (currentBill.nextThresholdUnits === 100 || currentBill.nextThresholdUnits === 200) {
      suggestions.push(
        `Keeping total cycle consumption <= ${currentBill.nextThresholdUnits} kWh avoids full-cycle tier repricing (${currentBill.unitsToNextThreshold.toFixed(1)} kWh buffer left).`
      );
    }
  }

  if (suggestions.length === 0) {
    suggestions.push(
      'Switch on appliances or run the accelerated demo to generate appliance-level efficiency recommendations.'
    );
  }

  return {
    highestAppliance: highest,
    topSharePercent,
    suggestions: suggestions.slice(0, 4),
  };
}
