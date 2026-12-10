import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ApplianceCategory,
  DataSourceMode,
  DemoSpeedMultiplier,
  HardwareFeedState,
  PaymentConfig,
  PaymentMethodMode,
  PaymentTargetScope,
  SimulationMode,
  SimulationSettings,
  SimulationState,
} from '../types/meter';
import { createSimulatedPaymentReceipt } from '../engines/paymentEngine';
import {
  applyPaymentToDevice,
  lookupDeviceBill,
  registerNewDevice,
  switchActiveDevice,
} from '../engines/deviceRegistry';
import type { TariffVerificationState } from '../types/tariff';
import {
  calculateInstantaneousLoadW,
  integrateSimulationTo,
} from '../engines/energyEngine';
import {
  OFFICIAL_TGSPDCL_DATASET,
  calculateTodayEnergyCostDelta,
  projectBillingCycleEnd,
  reconcileCycleDailyAllocations,
} from '../engines/tariffEngine';
import {
  checkOfficialTariffUpdates,
  loadCachedTariffVerification,
  resolveActiveTariffDataset,
} from '../engines/tariffVerification';
import {
  evaluateBudgetAndTariffAlerts,
  generateApplianceInsights,
} from '../engines/budgetEngine';
import { validateMeterReadingPacket } from '../engines/iotAdapter';
import {
  computeBillingCycleRange,
  getBillingCycleDayStats,
  getIstDateString,
  getMsUntilIstMidnight,
} from '../engines/timeEngine';
import { createInitialSimulationState } from './defaults';
import {
  MultiTabLeaderCoordinator,
  getStateStorageKey,
  loadActiveMode,
  loadOrCreateSimulationState,
  loadPersistedState,
  runAuthoritativeTick,
  saveActiveMode,
  savePersistedState,
} from './persistence';

function getOrCreateTabId(): string {
  if (typeof window === 'undefined') return 'server-tab';
  try {
    const existing = window.sessionStorage.getItem('sem_tab_id');
    if (existing) return existing;
    const generated = `tab-${Math.random().toString(36).slice(2, 10)}-${Date.now()}`;
    window.sessionStorage.setItem('sem_tab_id', generated);
    return generated;
  } catch {
    return `tab-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function useMeterSimulation() {
  const tabIdRef = useRef<string>(getOrCreateTabId());
  const [mode, setMode] = useState<SimulationMode>(() => loadActiveMode());
  const [verification, setVerification] = useState<TariffVerificationState>(() =>
    loadCachedTariffVerification()
  );
  const [isVerifyingTariff, setIsVerifyingTariff] = useState(false);

  const [state, setState] = useState<SimulationState>(() => {
    const initialMode = loadActiveMode();
    return loadOrCreateSimulationState(initialMode, Date.now(), OFFICIAL_TGSPDCL_DATASET);
  });

  const [isLeaderTab, setIsLeaderTab] = useState(true);
  const [hardwareFeed, setHardwareFeed] = useState<HardwareFeedState>({
    dataSourceMode: 'simulated',
    connected: false,
    protocol: 'mqtt',
    endpointUrl: 'wss://broker.local:8883/meters/esp32-hyd-001',
    deviceId: 'ESP32-HYD-LT1-001',
    lastPacket: null,
    lastReceivedAt: null,
    validationError: null,
  });

  const coordinatorRef = useRef<MultiTabLeaderCoordinator>(
    new MultiTabLeaderCoordinator(mode, tabIdRef.current)
  );
  const channelRef = useRef<BroadcastChannel | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const resolvedTariff = useMemo(
    () =>
      resolveActiveTariffDataset({
        useIllustrativeFallback: state.settings.useIllustrativeFallback,
        manualOverrides: state.settings.manualOverrides,
        verificationStatus: verification.status,
      }),
    [
      state.settings.useIllustrativeFallback,
      state.settings.manualOverrides,
      verification.status,
    ]
  );

  const datasetRef = useRef(resolvedTariff.dataset);
  datasetRef.current = resolvedTariff.dataset;

  const broadcastState = useCallback((nextState: SimulationState) => {
    try {
      channelRef.current?.postMessage({ type: 'STATE_SYNC', state: nextState });
    } catch {
      // Ignore BroadcastChannel closed errors
    }
  }, []);

  // Re-initialize coordinator & BroadcastChannel when mode switches
  useEffect(() => {
    coordinatorRef.current.releaseIfLeader();
    coordinatorRef.current = new MultiTabLeaderCoordinator(mode, tabIdRef.current);

    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(`sem_channel_${mode}`);
      channelRef.current = bc;
      bc.onmessage = (evt: MessageEvent<{ type?: string; state?: SimulationState }>) => {
        if (evt.data?.type === 'STATE_SYNC' && evt.data.state) {
          const incoming = evt.data.state;
          setState((prev) => (incoming.revision >= prev.revision ? incoming : prev));
        }
      };
    }

    const loaded = loadOrCreateSimulationState(mode, Date.now(), datasetRef.current);
    setState(loaded);

    const onStorage = (evt: StorageEvent) => {
      if (evt.key === getStateStorageKey(mode) && evt.newValue) {
        try {
          const parsed = JSON.parse(evt.newValue) as SimulationState;
          setState((prev) => (parsed.revision >= prev.revision ? parsed : prev));
        } catch {
          // Ignore malformed JSON
        }
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      window.removeEventListener('storage', onStorage);
      channelRef.current?.close();
      channelRef.current = null;
      coordinatorRef.current.releaseIfLeader();
    };
  }, [mode]);

  // Trigger live official tariff verification once on mount
  const triggerTariffVerification = useCallback(async () => {
    setIsVerifyingTariff(true);
    try {
      const next = await checkOfficialTariffUpdates(verification);
      setVerification(next);
    } finally {
      setIsVerifyingTariff(false);
    }
  }, [verification]);

  useEffect(() => {
    let mounted = true;
    setIsVerifyingTariff(true);
    checkOfficialTariffUpdates(loadCachedTariffVerification())
      .then((next) => {
        if (mounted) setVerification(next);
      })
      .finally(() => {
        if (mounted) setIsVerifyingTariff(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  // 1-second authoritative simulation heartbeat
  useEffect(() => {
    if (hardwareFeed.dataSourceMode === 'hardware_live') {
      return;
    }

    const tick = () => {
      const realNow = Date.now();
      const result = runAuthoritativeTick({
        coordinator: coordinatorRef.current,
        mode,
        realNowMs: realNow,
        dataset: datasetRef.current,
      });

      setIsLeaderTab(coordinatorRef.current.isOrBecomesLeader(realNow));
      if (result.state) {
        setState(result.state);
        if (result.integrated) {
          broadcastState(result.state);
        }
      }
    };

    const timer = window.setInterval(tick, 1000);
    const onUnload = () => coordinatorRef.current.releaseIfLeader();
    window.addEventListener('beforeunload', onUnload);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [mode, broadcastState, hardwareFeed.dataSourceMode]);

  /**
   * Helper: integrates elapsed time right up to realNow BEFORE applying a user mutation,
   * ensuring sub-second timestamp accuracy when toggling appliances or changing speed/settings.
   */
  const applyMutation = useCallback(
    (mutator: (latest: SimulationState, realNow: number) => SimulationState) => {
      const realNow = Date.now();
      const persisted = loadPersistedState(mode) ?? stateRef.current;

      let upToDate = persisted;
      if (!persisted.isPaused && hardwareFeed.dataSourceMode === 'simulated') {
        const targetSimMs =
          mode === 'realtime'
            ? realNow
            : persisted.simTimeMs +
              Math.max(0, realNow - persisted.lastRealTickMs) * persisted.speedMultiplier;
        upToDate = integrateSimulationTo(persisted, targetSimMs, datasetRef.current, realNow);
      }

      const next = mutator(upToDate, realNow);
      const committed: SimulationState = {
        ...next,
        revision: Math.max(next.revision, upToDate.revision) + 1,
        lastRealTickMs: realNow,
      };

      savePersistedState(committed);
      setState(committed);
      broadcastState(committed);
    },
    [mode, broadcastState, hardwareFeed.dataSourceMode]
  );

  const switchMode = useCallback((nextMode: SimulationMode) => {
    saveActiveMode(nextMode);
    setMode(nextMode);
  }, []);

  const toggleAppliance = useCallback(
    (id: string) => {
      applyMutation((s) => ({
        ...s,
        appliances: s.appliances.map((a) => (a.id === id ? { ...a, isOn: !a.isOn } : a)),
      }));
    },
    [applyMutation]
  );

  const updateApplianceWatts = useCallback(
    (id: string, watts: number) => {
      const safeWatts = Math.max(1, Math.min(25000, Math.round(watts)));
      applyMutation((s) => ({
        ...s,
        appliances: s.appliances.map((a) => (a.id === id ? { ...a, watts: safeWatts } : a)),
      }));
    },
    [applyMutation]
  );

  const addCustomAppliance = useCallback(
    (name: string, watts: number, category: ApplianceCategory = 'custom') => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const safeWatts = Math.max(1, Math.min(25000, Math.round(watts)));
      const id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      applyMutation((s) => ({
        ...s,
        appliances: [
          ...s.appliances,
          {
            id,
            name: trimmed,
            watts: safeWatts,
            isOn: true,
            isDefault: false,
            category,
            todayKwh: 0,
            todayRuntimeMs: 0,
            cycleKwh: 0,
            cycleRuntimeMs: 0,
            lifetimeKwh: 0,
          },
        ],
      }));
    },
    [applyMutation]
  );

  const removeAppliance = useCallback(
    (id: string) => {
      applyMutation((s) => ({
        ...s,
        appliances: s.appliances.filter((a) => a.id !== id || a.isDefault),
      }));
    },
    [applyMutation]
  );

  const setAllAppliances = useCallback(
    (turnOn: boolean) => {
      applyMutation((s) => ({
        ...s,
        appliances: s.appliances.map((a) => ({ ...a, isOn: turnOn })),
      }));
    },
    [applyMutation]
  );

  const togglePause = useCallback(() => {
    applyMutation((s, realNow) => {
      const nextPaused = !s.isPaused;
      return {
        ...s,
        isPaused: nextPaused,
        simTimeMs: s.mode === 'realtime' && !nextPaused ? realNow : s.simTimeMs,
        lastIntegratedSimMs: s.mode === 'realtime' && !nextPaused ? realNow : s.lastIntegratedSimMs,
        lastRealTickMs: realNow,
      };
    });
  }, [applyMutation]);

  const setDemoSpeed = useCallback(
    (speedMultiplier: DemoSpeedMultiplier) => {
      applyMutation((s) => ({
        ...s,
        speedMultiplier,
      }));
    },
    [applyMutation]
  );

  const resetSimulation = useCallback(
    (targetMode: SimulationMode = mode) => {
      const realNow = Date.now();
      const fresh = createInitialSimulationState(
        targetMode,
        realNow,
        targetMode === 'demo' ? stateRef.current.speedMultiplier : 1
      );
      fresh.revision = stateRef.current.revision + 1;
      savePersistedState(fresh);
      if (targetMode === mode) {
        setState(fresh);
        broadcastState(fresh);
      }
    },
    [mode, broadcastState]
  );

  const updateSettings = useCallback(
    (updater: (prev: SimulationSettings) => SimulationSettings) => {
      applyMutation((s) => {
        const nextSettings = updater(s.settings);
        // Recompute cycle range if billingCycleStartDay changed and dates weren't explicitly set
        if (nextSettings.billingCycleStartDay !== s.settings.billingCycleStartDay) {
          const range = computeBillingCycleRange(
            s.currentDateIst,
            nextSettings.billingCycleStartDay
          );
          nextSettings.billingCycleStartDateIst = range.startDateIst;
          nextSettings.billingCycleEndDateIst = range.endDateIst;
        }
        return {
          ...s,
          settings: nextSettings,
        };
      });
    },
    [applyMutation]
  );

  const setDataSourceMode = useCallback((dataSourceMode: DataSourceMode) => {
    setHardwareFeed((prev) => ({
      ...prev,
      dataSourceMode,
      validationError: null,
    }));
  }, []);

  const ingestHardwarePacket = useCallback((rawPacket: unknown) => {
    const res = validateMeterReadingPacket(rawPacket);
    if (!res.valid || !res.packet) {
      setHardwareFeed((prev) => ({
        ...prev,
        validationError: res.errors.join(' '),
      }));
      return res;
    }
    setHardwareFeed((prev) => ({
      ...prev,
      lastPacket: res.packet!,
      lastReceivedAt: new Date().toISOString(),
      validationError: null,
    }));
    return res;
  }, []);

  const updatePaymentConfig = useCallback(
    (patch: Partial<PaymentConfig>) => {
      applyMutation((s) => ({
        ...s,
        settings: {
          ...s.settings,
          paymentConfig: {
            ...s.settings.paymentConfig,
            ...patch,
          },
        },
      }));
    },
    [applyMutation]
  );

  const switchDevice = useCallback(
    (deviceId: string) => {
      applyMutation((s) => switchActiveDevice(s, deviceId));
    },
    [applyMutation]
  );

  const registerDevice = useCallback(
    (params: {
      deviceId: string;
      label: string;
      location?: string;
      initialCycleKwh?: number;
    }) => {
      let result: { ok: boolean; error?: string } = { ok: true };
      applyMutation((s) => {
        const res = registerNewDevice(s, params);
        result = { ok: res.ok, error: res.error };
        return res.state;
      });
      return result;
    },
    [applyMutation]
  );

  const getDeviceBill = useCallback(
    (deviceIdQuery: string) =>
      lookupDeviceBill(stateRef.current, deviceIdQuery, datasetRef.current),
    []
  );

  const recordSimulatedPayment = useCallback(
    (params: {
      deviceId?: string;
      scope: PaymentTargetScope;
      method: PaymentMethodMode;
      amountInr: number;
      unitsKwh: number;
      tierId: string;
    }) => {
      if (params.amountInr < 0.01) return null;
      const targetDeviceId = (params.deviceId ?? stateRef.current.activeDeviceId).trim().toUpperCase();
      const targetRecord = stateRef.current.devices[targetDeviceId];
      const receipt = createSimulatedPaymentReceipt({
        deviceId: targetDeviceId,
        scope: params.scope,
        method: params.method,
        amountInr: params.amountInr,
        unitsAtPaymentKwh: params.unitsKwh,
        tierId: params.tierId,
        serviceNumber:
          targetRecord?.linkedServiceNo ?? stateRef.current.settings.paymentConfig.serviceNumber,
      });

      applyMutation((s) =>
        applyPaymentToDevice(s, {
          targetDeviceId,
          scope: params.scope,
          receipt,
        })
      );
      return receipt;
    },
    [applyMutation]
  );

  // Derived real-time telemetry and billing metrics
  const isHardwareMode = hardwareFeed.dataSourceMode === 'hardware_live';
  const hardwarePacket = isHardwareMode ? hardwareFeed.lastPacket : null;

  const instantLoadW = isHardwareMode
    ? hardwarePacket?.activePowerW ?? 0
    : calculateInstantaneousLoadW(state.appliances);

  const effectiveTodayKwh = isHardwareMode ? 0 : state.todayKwh;
  const effectiveCycleKwh = isHardwareMode ? 0 : state.cycleKwh;
  const effectiveCumulativeKwh = isHardwareMode
    ? hardwarePacket?.cumulativeKwh ?? 0
    : state.settings.initialMeterReadingKwh + state.lifetimeKwh;

  const todayCostInfo = useMemo(
    () =>
      calculateTodayEnergyCostDelta(
        effectiveCycleKwh,
        effectiveTodayKwh,
        resolvedTariff.dataset,
        state.settings.billingOptions
      ),
    [effectiveCycleKwh, effectiveTodayKwh, resolvedTariff.dataset, state.settings.billingOptions]
  );

  const bill = todayCostInfo.currentBill;

  const cycleDayStats = useMemo(
    () =>
      getBillingCycleDayStats(
        getIstDateString(state.simTimeMs),
        state.settings.billingCycleStartDateIst,
        state.settings.billingCycleEndDateIst
      ),
    [
      state.simTimeMs,
      state.settings.billingCycleStartDateIst,
      state.settings.billingCycleEndDateIst,
    ]
  );

  const projection = useMemo(
    () =>
      projectBillingCycleEnd(
        effectiveCycleKwh,
        cycleDayStats.elapsedDays,
        cycleDayStats.totalDays,
        resolvedTariff.dataset,
        state.settings.billingOptions
      ),
    [
      effectiveCycleKwh,
      cycleDayStats.elapsedDays,
      cycleDayStats.totalDays,
      resolvedTariff.dataset,
      state.settings.billingOptions,
    ]
  );

  const cycleDaysArchive = useMemo(
    () =>
      state.dailyHistory.filter(
        (d) =>
          d.dateIst >= state.settings.billingCycleStartDateIst &&
          d.dateIst <= state.settings.billingCycleEndDateIst
      ),
    [
      state.dailyHistory,
      state.settings.billingCycleStartDateIst,
      state.settings.billingCycleEndDateIst,
    ]
  );

  const todayLiveArchiveRecord = useMemo(() => {
    const applianceKwh: Record<string, number> = {};
    const applianceNames: Record<string, string> = {};
    for (const app of state.appliances) {
      applianceKwh[app.id] = app.todayKwh;
      applianceNames[app.id] = app.name;
    }
    return {
      dateIst: state.currentDateIst,
      totalKwh: effectiveTodayKwh,
      marginalEnergyCostInr: todayCostInfo.todayTotalEnergyCostInr,
      hourlyKwh: state.todayHourlyKwh,
      applianceKwh,
      applianceNames,
    };
  }, [
    state.appliances,
    state.currentDateIst,
    effectiveTodayKwh,
    todayCostInfo.todayTotalEnergyCostInr,
    state.todayHourlyKwh,
  ]);

  const reconciliation = useMemo(
    () => reconcileCycleDailyAllocations(cycleDaysArchive, todayLiveArchiveRecord, bill),
    [cycleDaysArchive, todayLiveArchiveRecord, bill]
  );

  const alerts = useMemo(
    () =>
      evaluateBudgetAndTariffAlerts({
        todayKwh: effectiveTodayKwh,
        todayCostInr: todayCostInfo.todayTotalEnergyCostInr,
        currentBill: bill,
        projectedBill: projection.projectedBill,
        budgets: state.settings.budgets,
        sanctionedLoadKw: state.settings.billingOptions.sanctionedLoadKw,
        instantLoadW,
      }),
    [
      effectiveTodayKwh,
      todayCostInfo.todayTotalEnergyCostInr,
      bill,
      projection.projectedBill,
      state.settings.budgets,
      state.settings.billingOptions.sanctionedLoadKw,
      instantLoadW,
    ]
  );

  const insights = useMemo(
    () => generateApplianceInsights(state.appliances, bill),
    [state.appliances, bill]
  );

  const msUntilReset = getMsUntilIstMidnight(state.simTimeMs);
  const activeAppliancesCount = isHardwareMode
    ? 0
    : state.appliances.filter((a) => a.isOn).length;

  const dueCycleInr = Math.max(0, bill.totalPayableInr - (state.paidCycleInr ?? 0));
  const dueTodayInr = Math.max(
    0,
    todayCostInfo.todayTotalEnergyCostInr - (state.paidTodayInr ?? 0)
  );

  const deviceList = useMemo(
    () => Object.values(state.devices ?? {}),
    [state.devices]
  );
  const activeDevice = state.devices?.[state.activeDeviceId];

  return {
    mode,
    state,
    activeDeviceId: state.activeDeviceId,
    activeDevice,
    deviceList,
    isLeaderTab,
    verification,
    isVerifyingTariff,
    resolvedTariff,
    instantLoadW,
    effectiveTodayKwh,
    effectiveCycleKwh,
    effectiveCumulativeKwh,
    todayCostInfo,
    bill,
    cycleDayStats,
    projection,
    reconciliation,
    alerts,
    insights,
    msUntilReset,
    activeAppliancesCount,
    dueCycleInr,
    dueTodayInr,
    hardwareFeed,
    switchMode,
    switchDevice,
    registerDevice,
    getDeviceBill,
    toggleAppliance,
    updateApplianceWatts,
    addCustomAppliance,
    removeAppliance,
    setAllAppliances,
    togglePause,
    setDemoSpeed,
    resetSimulation,
    updateSettings,
    triggerTariffVerification,
    setDataSourceMode,
    ingestHardwarePacket,
    updatePaymentConfig,
    recordSimulatedPayment,
  };
}
