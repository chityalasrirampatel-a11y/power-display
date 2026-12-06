import { describe, expect, it } from 'vitest';
import { OFFICIAL_TGSPDCL_DATASET } from '../src/engines/tariffEngine';
import {
  MultiTabLeaderCoordinator,
  type StorageAdapter,
  clearPersistedState,
  loadOrCreateSimulationState,
  loadPersistedState,
  runAuthoritativeTick,
  savePersistedState,
} from '../src/store/persistence';
import { createInitialSimulationState } from '../src/store/defaults';

function createMemoryStorage(): StorageAdapter {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };
}

describe('simulationClock — 3600x demo speed, cycle boundaries, pause & isolation', () => {
  it('advances 1 simulated hour per real second at 3,600x, crossing midnight IST and billing cycle boundary cleanly', () => {
    const storage = createMemoryStorage();
    // Start at 2026-12-31 22:00:00 IST (16:30:00 UTC)
    const startMs = Date.UTC(2026, 11, 31, 16, 30, 0);
    const demo = createInitialSimulationState('demo', startMs, 3600);
    demo.appliances = demo.appliances.map((a) => ({
      ...a,
      isOn: a.id === 'electric-iron', // 1000 W
    }));
    savePersistedState(demo, storage);

    const coord = new MultiTabLeaderCoordinator('demo', 'tab-demo', storage);

    // Simulate 5 real seconds (5 * 3600s = 5 simulated hours -> 2027-01-01 03:00:00 IST)
    let realClock = startMs;
    for (let i = 0; i < 5; i++) {
      realClock += 1000;
      const tick = runAuthoritativeTick({
        coordinator: coord,
        mode: 'demo',
        realNowMs: realClock,
        dataset: OFFICIAL_TGSPDCL_DATASET,
        storage,
      });
      expect(tick.integrated).toBe(true);
    }

    const finalState = loadPersistedState('demo', storage)!;
    expect(finalState.currentDateIst).toBe('2027-01-01');
    // Dec 31 22:00-24:00 (2h * 1kW) archived
    expect(finalState.dailyHistory).toHaveLength(1);
    expect(finalState.dailyHistory[0].dateIst).toBe('2026-12-31');
    expect(finalState.dailyHistory[0].totalKwh).toBeCloseTo(2.0, 6);

    // Billing cycle (Dec 1 - Dec 31) rolled over at 2027-01-01 00:00 IST!
    expect(finalState.cycleHistory).toHaveLength(1);
    expect(finalState.cycleHistory[0].startDateIst).toBe('2026-12-01');
    expect(finalState.cycleHistory[0].endDateIst).toBe('2026-12-31');
    expect(finalState.cycleHistory[0].totalKwh).toBeCloseTo(2.0, 6);

    // New Jan cycle has 3 hours (00:00 - 03:00 IST) = 3.0 kWh; lifetime has all 5.0 kWh
    expect(finalState.todayKwh).toBeCloseTo(3.0, 6);
    expect(finalState.cycleKwh).toBeCloseTo(3.0, 6);
    expect(finalState.lifetimeKwh).toBeCloseTo(5.0, 6);
    expect(finalState.settings.billingCycleStartDateIst).toBe('2027-01-01');
    expect(finalState.settings.billingCycleEndDateIst).toBe('2027-01-31');
  });

  it('keeps Demo storage isolated from Real-Time records and freezes accumulation when paused', () => {
    const storage = createMemoryStorage();
    const t0 = Date.UTC(2026, 11, 6, 6, 0, 0);

    const rt = createInitialSimulationState('realtime', t0);
    rt.appliances = rt.appliances.map((a) => ({ ...a, isOn: a.id === 'electric-iron' }));
    savePersistedState(rt, storage);

    const demo = createInitialSimulationState('demo', t0, 3600);
    demo.appliances = demo.appliances.map((a) => ({ ...a, isOn: a.id === 'electric-iron' }));
    savePersistedState(demo, storage);

    const rtCoord = new MultiTabLeaderCoordinator('realtime', 't1', storage);
    const demoCoord = new MultiTabLeaderCoordinator('demo', 't1', storage);

    runAuthoritativeTick({
      coordinator: rtCoord,
      mode: 'realtime',
      realNowMs: t0 + 10_000,
      dataset: OFFICIAL_TGSPDCL_DATASET,
      storage,
    });
    runAuthoritativeTick({
      coordinator: demoCoord,
      mode: 'demo',
      realNowMs: t0 + 10_000,
      dataset: OFFICIAL_TGSPDCL_DATASET,
      storage,
    });

    // Clear demo store; real-time store must remain intact
    clearPersistedState('demo', storage);
    const rtAfter = loadOrCreateSimulationState('realtime', t0 + 10_000, OFFICIAL_TGSPDCL_DATASET, storage);
    expect(rtAfter.todayKwh).toBeCloseTo(10 / 3600, 9);
    expect(loadPersistedState('demo', storage)).toBeNull();

    // Pause Real-Time and advance clock: zero accumulation during pause
    savePersistedState({ ...rtAfter, isPaused: true }, storage);
    runAuthoritativeTick({
      coordinator: rtCoord,
      mode: 'realtime',
      realNowMs: t0 + 60_000,
      dataset: OFFICIAL_TGSPDCL_DATASET,
      storage,
    });
    const rtPaused = loadPersistedState('realtime', storage)!;
    expect(rtPaused.todayKwh).toBeCloseTo(10 / 3600, 9);
  });
});
