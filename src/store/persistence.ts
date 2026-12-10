import type { SimulationMode, SimulationState } from '../types/meter';
import type { TariffDataset } from '../types/tariff';
import { integrateSimulationTo } from '../engines/energyEngine';
import { createInitialSimulationState } from './defaults';

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const STATE_KEYS: Record<SimulationMode, string> = {
  realtime: 'sem_state_realtime_v1',
  demo: 'sem_state_demo_v1',
};

const LEADER_KEYS: Record<SimulationMode, string> = {
  realtime: 'sem_leader_realtime_v1',
  demo: 'sem_leader_demo_v1',
};

const ACTIVE_MODE_KEY = 'sem_active_mode_v1';
const HARDWARE_FEED_KEY = 'sem_hardware_feed_v1';
const LEASE_DURATION_MS = 3500;

interface LeaderLease {
  tabId: string;
  leaseUntil: number;
}

export function getBrowserStorage(): StorageAdapter {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  const memory = new Map<string, string>();
  return {
    getItem: (k) => memory.get(k) ?? null,
    setItem: (k, v) => memory.set(k, v),
    removeItem: (k) => memory.delete(k),
  };
}

export function getStateStorageKey(mode: SimulationMode): string {
  return STATE_KEYS[mode];
}

export function getLeaderStorageKey(mode: SimulationMode): string {
  return LEADER_KEYS[mode];
}

export function loadActiveMode(storage: StorageAdapter = getBrowserStorage()): SimulationMode {
  const val = storage.getItem(ACTIVE_MODE_KEY);
  return val === 'demo' ? 'demo' : 'realtime';
}

export function saveActiveMode(
  mode: SimulationMode,
  storage: StorageAdapter = getBrowserStorage()
): void {
  try {
    storage.setItem(ACTIVE_MODE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
}

export function loadPersistedState(
  mode: SimulationMode,
  storage: StorageAdapter = getBrowserStorage()
): SimulationState | null {
  try {
    const raw = storage.getItem(STATE_KEYS[mode]);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SimulationState;
    if (
      !parsed ||
      parsed.schemaVersion !== 1 ||
      parsed.mode !== mode ||
      !Array.isArray(parsed.appliances)
    ) {
      return null;
    }
    const defaults = createInitialSimulationState(mode, parsed.simTimeMs || Date.now());
    const activeDeviceId =
      typeof parsed.activeDeviceId === 'string' && parsed.activeDeviceId.trim()
        ? parsed.activeDeviceId
        : defaults.activeDeviceId;

    const mergedDevices = {
      ...defaults.devices,
      ...(parsed.devices && typeof parsed.devices === 'object' ? parsed.devices : {}),
    };

    if (!mergedDevices[activeDeviceId]) {
      mergedDevices[activeDeviceId] = {
        deviceId: activeDeviceId,
        label: 'Primary Meter',
        location: 'Hyderabad · LT-I Domestic',
        linkedServiceNo: parsed.settings?.paymentConfig?.serviceNumber ?? 'TGSPDCL-104298731',
        appliances: parsed.appliances,
        todayKwh: parsed.todayKwh ?? 0,
        todayMarginalEnergyCostInr: parsed.todayMarginalEnergyCostInr ?? 0,
        todayHourlyKwh: parsed.todayHourlyKwh ?? Array<number>(24).fill(0),
        cycleKwh: parsed.cycleKwh ?? 0,
        lifetimeKwh: parsed.lifetimeKwh ?? 0,
        paidCycleInr: typeof parsed.paidCycleInr === 'number' ? parsed.paidCycleInr : 0,
        paidTodayInr: typeof parsed.paidTodayInr === 'number' ? parsed.paidTodayInr : 0,
        dailyHistory: parsed.dailyHistory ?? [],
        cycleHistory: parsed.cycleHistory ?? [],
      };
    }

    return {
      ...defaults,
      ...parsed,
      activeDeviceId,
      devices: mergedDevices,
      paidCycleInr: typeof parsed.paidCycleInr === 'number' ? parsed.paidCycleInr : 0,
      paidTodayInr: typeof parsed.paidTodayInr === 'number' ? parsed.paidTodayInr : 0,
      paymentHistory: Array.isArray(parsed.paymentHistory) ? parsed.paymentHistory : [],
      settings: {
        ...defaults.settings,
        ...parsed.settings,
        paymentConfig: {
          ...defaults.settings.paymentConfig,
          ...(parsed.settings?.paymentConfig ?? {}),
        },
      },
    };
  } catch {
    return null;
  }
}

export function savePersistedState(
  state: SimulationState,
  storage: StorageAdapter = getBrowserStorage()
): void {
  try {
    storage.setItem(STATE_KEYS[state.mode], JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

export function clearPersistedState(
  mode: SimulationMode,
  storage: StorageAdapter = getBrowserStorage()
): void {
  try {
    storage.removeItem(STATE_KEYS[mode]);
  } catch {
    // Ignore
  }
}

export function loadOrCreateSimulationState(
  mode: SimulationMode,
  nowMs: number,
  dataset: TariffDataset,
  storage: StorageAdapter = getBrowserStorage()
): SimulationState {
  const existing = loadPersistedState(mode, storage);
  if (!existing) {
    const fresh = createInitialSimulationState(mode, nowMs);
    savePersistedState(fresh, storage);
    return fresh;
  }

  // Reopen reconciliation:
  // In Real-Time mode, reconcile actual elapsed wall-clock time since lastIntegratedSimMs (splitting across IST midnights)
  if (mode === 'realtime') {
    if (existing.isPaused) {
      const reconciled: SimulationState = {
        ...existing,
        simTimeMs: nowMs,
        lastIntegratedSimMs: nowMs,
        lastRealTickMs: nowMs,
      };
      savePersistedState(reconciled, storage);
      return reconciled;
    }
    if (nowMs > existing.lastIntegratedSimMs) {
      const reconciled = integrateSimulationTo(existing, nowMs, dataset, nowMs);
      savePersistedState(reconciled, storage);
      return reconciled;
    }
    return existing;
  }

  // In Demo mode, avoid runaway multi-day integration while the browser was closed;
  // resume cleanly from persisted simTimeMs with updated lastRealTickMs.
  const resumedDemo: SimulationState = {
    ...existing,
    lastRealTickMs: nowMs,
  };
  savePersistedState(resumedDemo, storage);
  return resumedDemo;
}

/**
 * Coordinates single-authoritative leader election across browser tabs so multiple open tabs
 * never integrate the same elapsed interval twice.
 */
export class MultiTabLeaderCoordinator {
  public readonly tabId: string;
  private readonly mode: SimulationMode;
  private readonly storage: StorageAdapter;

  constructor(
    mode: SimulationMode,
    tabId: string,
    storage: StorageAdapter = getBrowserStorage()
  ) {
    this.mode = mode;
    this.tabId = tabId;
    this.storage = storage;
  }

  public isOrBecomesLeader(realNowMs: number): boolean {
    const key = LEADER_KEYS[this.mode];
    const current = this.readLease();
    if (!current || current.leaseUntil <= realNowMs || current.tabId === this.tabId) {
      const nextLease: LeaderLease = {
        tabId: this.tabId,
        leaseUntil: realNowMs + LEASE_DURATION_MS,
      };
      try {
        this.storage.setItem(key, JSON.stringify(nextLease));
      } catch {
        return true;
      }
      // Re-read immediately to verify ownership
      const verify = this.readLease();
      return !verify || verify.tabId === this.tabId;
    }
    return false;
  }

  public releaseIfLeader(): void {
    const key = LEADER_KEYS[this.mode];
    const current = this.readLease();
    if (current && current.tabId === this.tabId) {
      try {
        this.storage.removeItem(key);
      } catch {
        // Ignore
      }
    }
  }

  private readLease(): LeaderLease | null {
    try {
      const raw = this.storage.getItem(LEADER_KEYS[this.mode]);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<LeaderLease>;
      if (typeof parsed.tabId === 'string' && typeof parsed.leaseUntil === 'number') {
        return { tabId: parsed.tabId, leaseUntil: parsed.leaseUntil };
      }
      return null;
    } catch {
      return null;
    }
  }
}

/**
 * Performs one authoritative simulation tick ONLY if this coordinator holds the leader lease.
 * Reads the latest state from storage first so state transitions or earlier leader ticks are never overwritten.
 */
export function runAuthoritativeTick(params: {
  coordinator: MultiTabLeaderCoordinator;
  mode: SimulationMode;
  realNowMs: number;
  dataset: TariffDataset;
  storage?: StorageAdapter;
}): { integrated: boolean; state: SimulationState | null } {
  const storage = params.storage ?? getBrowserStorage();
  const isLeader = params.coordinator.isOrBecomesLeader(params.realNowMs);
  const latest = loadPersistedState(params.mode, storage);

  if (!latest) {
    return { integrated: false, state: null };
  }

  if (!isLeader) {
    return { integrated: false, state: latest };
  }

  if (latest.isPaused) {
    if (params.mode === 'realtime') {
      const synced: SimulationState = {
        ...latest,
        simTimeMs: params.realNowMs,
        lastIntegratedSimMs: params.realNowMs,
        lastRealTickMs: params.realNowMs,
      };
      savePersistedState(synced, storage);
      return { integrated: false, state: synced };
    }
    const synced: SimulationState = {
      ...latest,
      lastRealTickMs: params.realNowMs,
    };
    savePersistedState(synced, storage);
    return { integrated: false, state: synced };
  }

  const targetSimMs =
    params.mode === 'realtime'
      ? params.realNowMs
      : latest.simTimeMs +
        Math.max(0, params.realNowMs - latest.lastRealTickMs) * latest.speedMultiplier;

  const updated = integrateSimulationTo(latest, targetSimMs, params.dataset, params.realNowMs);
  savePersistedState(updated, storage);
  return { integrated: true, state: updated };
}

export { HARDWARE_FEED_KEY };
