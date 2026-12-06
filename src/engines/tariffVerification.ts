import type { TariffCheckResponse } from '../../api/tariff-check';
import type { ManualTariffOverrides, TariffDataset, TariffSourceStatus, TariffVerificationState } from '../types/tariff';
import {
  ILLUSTRATIVE_FALLBACK_DATASET,
  OFFICIAL_TGSPDCL_DATASET,
  applyManualOverrides,
} from './tariffEngine';

const TARIFF_CACHE_KEY = 'sem_verified_tariff_cache_v1';

export interface CachedTariffVerification {
  status: TariffSourceStatus;
  lastCheckedAt: string | null;
  lastVerifiedAt: string | null;
  latestUpstreamYear: string | null;
  latestUpstreamDescription: string | null;
  message: string;
}

export function loadCachedTariffVerification(): TariffVerificationState {
  const defaultState: TariffVerificationState = {
    status: 'offline_cached',
    lastCheckedAt: null,
    lastVerifiedAt: OFFICIAL_TGSPDCL_DATASET.verifiedAt,
    activeDatasetVersion: OFFICIAL_TGSPDCL_DATASET.datasetVersion,
    latestUpstreamYear: OFFICIAL_TGSPDCL_DATASET.financialYear,
    latestUpstreamDescription: 'Audited FY 2026-27 TGSPDCL LT-I Domestic Snapshot',
    message: 'Using audited local FY 2026-27 tariff dataset pending live upstream check.',
  };

  if (typeof window === 'undefined' || !window.localStorage) {
    return defaultState;
  }

  try {
    const raw = window.localStorage.getItem(TARIFF_CACHE_KEY);
    if (!raw) return defaultState;
    const parsed = JSON.parse(raw) as Partial<CachedTariffVerification>;
    return {
      status: parsed.status ?? 'offline_cached',
      lastCheckedAt: parsed.lastCheckedAt ?? null,
      lastVerifiedAt: parsed.lastVerifiedAt ?? OFFICIAL_TGSPDCL_DATASET.verifiedAt,
      activeDatasetVersion: OFFICIAL_TGSPDCL_DATASET.datasetVersion,
      latestUpstreamYear: parsed.latestUpstreamYear ?? OFFICIAL_TGSPDCL_DATASET.financialYear,
      latestUpstreamDescription:
        parsed.latestUpstreamDescription ?? defaultState.latestUpstreamDescription,
      message: parsed.message ?? defaultState.message,
    };
  } catch {
    return defaultState;
  }
}

export function saveCachedTariffVerification(state: TariffVerificationState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const toStore: CachedTariffVerification = {
      status: state.status,
      lastCheckedAt: state.lastCheckedAt,
      lastVerifiedAt: state.lastVerifiedAt,
      latestUpstreamYear: state.latestUpstreamYear,
      latestUpstreamDescription: state.latestUpstreamDescription,
      message: state.message,
    };
    window.localStorage.setItem(TARIFF_CACHE_KEY, JSON.stringify(toStore));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Resolves the effective tariff dataset based on verified snapshot, manual overrides,
 * or explicit illustrative fallback mode. Never fabricates unverified rates as live.
 */
export function resolveActiveTariffDataset(options: {
  useIllustrativeFallback: boolean;
  manualOverrides: ManualTariffOverrides;
  verificationStatus: TariffSourceStatus;
}): {
  dataset: TariffDataset;
  effectiveStatus: TariffSourceStatus;
  statusLabel: string;
} {
  if (options.manualOverrides.enabled) {
    const base = options.useIllustrativeFallback
      ? ILLUSTRATIVE_FALLBACK_DATASET
      : OFFICIAL_TGSPDCL_DATASET;
    return {
      dataset: applyManualOverrides(base, options.manualOverrides),
      effectiveStatus: 'manual_override',
      statusLabel: 'Manual Custom Tariff Override',
    };
  }

  if (options.useIllustrativeFallback) {
    return {
      dataset: ILLUSTRATIVE_FALLBACK_DATASET,
      effectiveStatus: 'illustrative_fallback',
      statusLabel: 'Illustrative Fallback (Not Official Live Rates)',
    };
  }

  if (options.verificationStatus === 'verified_live') {
    return {
      dataset: OFFICIAL_TGSPDCL_DATASET,
      effectiveStatus: 'verified_live',
      statusLabel: 'Verified FY 2026-27 (Live Checked)',
    };
  }

  return {
    dataset: OFFICIAL_TGSPDCL_DATASET,
    effectiveStatus: 'offline_cached',
    statusLabel: 'Last Verified Dataset (Offline Fallback)',
  };
}

/**
 * Calls the serverless `/api/tariff-check` endpoint to check TGERC & TGSPDCL official publications.
 * Falls back cleanly to last verified cached dataset on network failure.
 */
export async function checkOfficialTariffUpdates(
  previousState: TariffVerificationState,
  fetcher: typeof fetch = fetch
): Promise<TariffVerificationState> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetcher('/api/tariff-check', { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const payload = (await res.json()) as TariffCheckResponse;
    const nextStatus: TariffSourceStatus =
      payload.status === 'verified_live' ? 'verified_live' : 'offline_cached';

    const nextState: TariffVerificationState = {
      status: nextStatus,
      lastCheckedAt: payload.checkedAt,
      lastVerifiedAt:
        payload.status === 'verified_live' ? payload.checkedAt : previousState.lastVerifiedAt,
      activeDatasetVersion: OFFICIAL_TGSPDCL_DATASET.datasetVersion,
      latestUpstreamYear:
        payload.tgspdcl.latestFinYear ?? previousState.latestUpstreamYear,
      latestUpstreamDescription:
        payload.tgspdcl.latestDescription ??
        payload.tgerc.latestScheduleLabel ??
        previousState.latestUpstreamDescription,
      message: payload.validationNote,
    };

    saveCachedTariffVerification(nextState);
    return nextState;
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Network unavailable';
    const fallbackState: TariffVerificationState = {
      ...previousState,
      status: 'offline_cached',
      lastCheckedAt: new Date().toISOString(),
      message: `Live tariff check failed (${reason}). Using last verified FY 2026-27 dataset.`,
    };
    saveCachedTariffVerification(fallbackState);
    return fallbackState;
  } finally {
    clearTimeout(timer);
  }
}
