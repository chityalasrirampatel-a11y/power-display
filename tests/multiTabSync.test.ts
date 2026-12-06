import { describe, expect, it } from 'vitest';
import { OFFICIAL_TGSPDCL_DATASET } from '../src/engines/tariffEngine';
import { createInitialSimulationState } from '../src/store/defaults';
import {
  MultiTabLeaderCoordinator,
  type StorageAdapter,
  loadPersistedState,
  runAuthoritativeTick,
  savePersistedState,
} from '../src/store/persistence';

function createSharedStorage(): StorageAdapter {
  const store = new Map<string, string>();
  return {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
  };
}

describe('multiTabSync — prevents duplicate accumulation across multiple open tabs', () => {
  it('only the leader tab integrates energy when two tabs tick concurrently', () => {
    const sharedStorage = createSharedStorage();
    const startMs = Date.UTC(2026, 11, 6, 8, 0, 0);

    const initial = createInitialSimulationState('realtime', startMs);
    initial.appliances = initial.appliances.map((a) => ({
      ...a,
      isOn: a.id === 'electric-iron', // 1000 W
    }));
    savePersistedState(initial, sharedStorage);

    const tabA = new MultiTabLeaderCoordinator('realtime', 'tab-A', sharedStorage);
    const tabB = new MultiTabLeaderCoordinator('realtime', 'tab-B', sharedStorage);

    // Simulate 10 seconds where BOTH tabs tick every second
    for (let sec = 1; sec <= 10; sec++) {
      const now = startMs + sec * 1000;
      const resA = runAuthoritativeTick({
        coordinator: tabA,
        mode: 'realtime',
        realNowMs: now,
        dataset: OFFICIAL_TGSPDCL_DATASET,
        storage: sharedStorage,
      });
      const resB = runAuthoritativeTick({
        coordinator: tabB,
        mode: 'realtime',
        realNowMs: now,
        dataset: OFFICIAL_TGSPDCL_DATASET,
        storage: sharedStorage,
      });

      expect(resA.integrated).toBe(true);
      expect(resB.integrated).toBe(false);
    }

    const finalState = loadPersistedState('realtime', sharedStorage)!;
    // Exactly 10 seconds at 1000 W = 10/3600 kWh (not 20/3600 kWh!)
    expect(finalState.todayKwh).toBeCloseTo(10 / 3600, 9);
  });

  it('hands over leadership seamlessly after lease expiration with zero gap or double count', () => {
    const sharedStorage = createSharedStorage();
    const startMs = Date.UTC(2026, 11, 6, 8, 0, 0);

    const initial = createInitialSimulationState('realtime', startMs);
    initial.appliances = initial.appliances.map((a) => ({
      ...a,
      isOn: a.id === 'electric-iron', // 1000 W
    }));
    savePersistedState(initial, sharedStorage);

    const tabA = new MultiTabLeaderCoordinator('realtime', 'tab-A', sharedStorage);
    const tabB = new MultiTabLeaderCoordinator('realtime', 'tab-B', sharedStorage);

    // Tab A ticks at t+1s
    const tick1 = runAuthoritativeTick({
      coordinator: tabA,
      mode: 'realtime',
      realNowMs: startMs + 1000,
      dataset: OFFICIAL_TGSPDCL_DATASET,
      storage: sharedStorage,
    });
    expect(tick1.integrated).toBe(true);

    // Tab A disappears; 5 seconds later (lease duration 3.5s expired), Tab B ticks at t+6s
    const tick2 = runAuthoritativeTick({
      coordinator: tabB,
      mode: 'realtime',
      realNowMs: startMs + 6000,
      dataset: OFFICIAL_TGSPDCL_DATASET,
      storage: sharedStorage,
    });
    expect(tick2.integrated).toBe(true);
    expect(tick2.state!.todayKwh).toBeCloseTo(6 / 3600, 9);
  });
});
