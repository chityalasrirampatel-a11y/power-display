import { describe, expect, it } from 'vitest';
import {
  calculateInstantaneousLoadW,
  computeIntervalEnergyKwh,
  integrateSimulationTo,
} from '../src/engines/energyEngine';
import { OFFICIAL_TGSPDCL_DATASET } from '../src/engines/tariffEngine';
import { MS_PER_HOUR, getIstDateString } from '../src/engines/timeEngine';
import { createInitialSimulationState } from '../src/store/defaults';

describe('energyEngine — timestamp integration & midnight IST split', () => {
  it('produces exactly 1.000 kWh for a 1,000 W appliance running 1 hour', () => {
    const startMs = Date.UTC(2026, 11, 6, 4, 30, 0); // 10:00:00 IST
    const state = createInitialSimulationState('realtime', startMs);
    state.appliances = state.appliances.map((a) => ({
      ...a,
      isOn: a.id === 'electric-iron', // 1,000 W
    }));

    expect(calculateInstantaneousLoadW(state.appliances)).toBe(1000);

    const afterOneHour = integrateSimulationTo(state, startMs + MS_PER_HOUR, OFFICIAL_TGSPDCL_DATASET);
    expect(afterOneHour.todayKwh).toBeCloseTo(1.0, 9);
    expect(afterOneHour.cycleKwh).toBeCloseTo(1.0, 9);
    expect(afterOneHour.lifetimeKwh).toBeCloseTo(1.0, 9);

    const iron = afterOneHour.appliances.find((a) => a.id === 'electric-iron')!;
    expect(iron.todayKwh).toBeCloseTo(1.0, 9);
    expect(iron.todayRuntimeMs).toBe(MS_PER_HOUR);
  });

  it('sums AC (1500W) + Ceiling fan (75W) + TV (100W) to 1675 W -> 1.675 kWh/hr, and switching off stops accumulation', () => {
    const startMs = Date.UTC(2026, 11, 6, 5, 0, 0); // 10:30:00 IST
    const state = createInitialSimulationState('realtime', startMs);
    state.appliances = state.appliances.map((a) => ({
      ...a,
      isOn: ['air-conditioner', 'ceiling-fan', 'television'].includes(a.id),
    }));

    expect(calculateInstantaneousLoadW(state.appliances)).toBe(1675);

    // Run 30 minutes with all 3 ON -> 0.8375 kWh
    const halfHour = integrateSimulationTo(
      state,
      startMs + MS_PER_HOUR / 2,
      OFFICIAL_TGSPDCL_DATASET
    );
    expect(halfHour.todayKwh).toBeCloseTo(0.8375, 9);

    // Switch OFF TV (100 W); load drops to 1575 W; TV stops accumulating
    halfHour.appliances = halfHour.appliances.map((a) =>
      a.id === 'television' ? { ...a, isOn: false } : a
    );
    expect(calculateInstantaneousLoadW(halfHour.appliances)).toBe(1575);

    const fullHour = integrateSimulationTo(
      halfHour,
      startMs + MS_PER_HOUR,
      OFFICIAL_TGSPDCL_DATASET
    );
    const tv = fullHour.appliances.find((a) => a.id === 'television')!;
    expect(tv.todayKwh).toBeCloseTo(0.05, 9);
    expect(fullHour.todayKwh).toBeCloseTo(0.8375 + 1.575 / 2, 9);
  });

  it('matches continuous integration across irregular sub-second timestamp intervals', () => {
    const startMs = Date.UTC(2026, 11, 6, 3, 0, 0);
    let s = createInitialSimulationState('realtime', startMs);
    s.appliances = s.appliances.map((a) => ({ ...a, isOn: a.id === 'water-heater' })); // 2000 W

    const steps = [333, 1277, 15000, 483390, MS_PER_HOUR - 500000];
    let t = startMs;
    for (const dt of steps) {
      t += dt;
      s = integrateSimulationTo(s, t, OFFICIAL_TGSPDCL_DATASET);
    }
    expect(s.todayKwh).toBeCloseTo(2.0, 9);
    expect(computeIntervalEnergyKwh(2000, MS_PER_HOUR)).toBeCloseTo(2.0, 9);
  });

  it('splits midnight IST crossings accurately, archives day, clears only today counters, and preserves cycle/lifetime totals', () => {
    // 2026-12-06 23:30:00 IST = 2026-12-06 18:00:00 UTC
    const startMs = Date.UTC(2026, 11, 6, 18, 0, 0);
    expect(getIstDateString(startMs)).toBe('2026-12-06');

    const state = createInitialSimulationState('realtime', startMs);
    state.appliances = state.appliances.map((a) => ({
      ...a,
      isOn: a.id === 'electric-iron', // 1000 W
    }));

    // Advance 1 hour across midnight IST -> 2026-12-07 00:30:00 IST
    const endMs = startMs + MS_PER_HOUR;
    expect(getIstDateString(endMs)).toBe('2026-12-07');

    const afterMidnight = integrateSimulationTo(state, endMs, OFFICIAL_TGSPDCL_DATASET);

    expect(afterMidnight.currentDateIst).toBe('2026-12-07');
    expect(afterMidnight.dailyHistory).toHaveLength(1);
    expect(afterMidnight.dailyHistory[0].dateIst).toBe('2026-12-06');
    expect(afterMidnight.dailyHistory[0].totalKwh).toBeCloseTo(0.5, 9);
    expect(afterMidnight.dailyHistory[0].hourlyKwh[23]).toBeCloseTo(0.5, 9);

    // Today counters reset at midnight, so only 0.5 kWh from 00:00-00:30 IST remains in todayKwh
    expect(afterMidnight.todayKwh).toBeCloseTo(0.5, 9);
    expect(afterMidnight.todayHourlyKwh[0]).toBeCloseTo(0.5, 9);
    expect(afterMidnight.todayHourlyKwh[23]).toBe(0);

    // Cycle and lifetime totals retain the full 1.0 kWh
    expect(afterMidnight.cycleKwh).toBeCloseTo(1.0, 9);
    expect(afterMidnight.lifetimeKwh).toBeCloseTo(1.0, 9);
  });
});
