import { describe, expect, it } from 'vitest';
import { evaluateBudgetAndTariffAlerts } from '../src/engines/budgetEngine';
import { createSampleEsp32Packet, validateMeterReadingPacket } from '../src/engines/iotAdapter';
import {
  ILLUSTRATIVE_FALLBACK_DATASET,
  OFFICIAL_TGSPDCL_DATASET,
  calculateCycleBill,
  createDefaultManualOverrides,
} from '../src/engines/tariffEngine';
import {
  checkOfficialTariffUpdates,
  resolveActiveTariffDataset,
} from '../src/engines/tariffVerification';
import type { TariffVerificationState } from '../src/types/tariff';

describe('iotAndFallback — offline tariff fallback, illustrative labeling, IoT validation & alerts', () => {
  it('falls back cleanly to last verified dataset on network failure', async () => {
    const prev: TariffVerificationState = {
      status: 'verified_live',
      lastCheckedAt: null,
      lastVerifiedAt: OFFICIAL_TGSPDCL_DATASET.verifiedAt,
      activeDatasetVersion: OFFICIAL_TGSPDCL_DATASET.datasetVersion,
      latestUpstreamYear: '2026-27',
      latestUpstreamDescription: 'RST FY 2026-27',
      message: 'Previously verified',
    };

    const failingFetch = (() => Promise.reject(new Error('ETIMEDOUT'))) as unknown as typeof fetch;
    const next = await checkOfficialTariffUpdates(prev, failingFetch);

    expect(next.status).toBe('offline_cached');
    expect(next.lastVerifiedAt).toBe(OFFICIAL_TGSPDCL_DATASET.verifiedAt);
    expect(next.message).toContain('ETIMEDOUT');

    const resolved = resolveActiveTariffDataset({
      useIllustrativeFallback: false,
      manualOverrides: createDefaultManualOverrides(),
      verificationStatus: next.status,
    });
    expect(resolved.effectiveStatus).toBe('offline_cached');
    expect(resolved.dataset.datasetVersion).toBe(OFFICIAL_TGSPDCL_DATASET.datasetVersion);
  });

  it('labels illustrative fallback explicitly and applies distinct sample rates', () => {
    const resolved = resolveActiveTariffDataset({
      useIllustrativeFallback: true,
      manualOverrides: createDefaultManualOverrides(),
      verificationStatus: 'offline_cached',
    });
    expect(resolved.effectiveStatus).toBe('illustrative_fallback');
    expect(resolved.statusLabel).toContain('Illustrative');
    expect(resolved.dataset.datasetVersion).toBe(ILLUSTRATIVE_FALLBACK_DATASET.datasetVersion);
  });

  it('validates ESP32/MQTT MeterReadingPacket payloads strictly', () => {
    const validSample = createSampleEsp32Packet('ESP32-HYD-01', 1675, 142.85);
    const validRes = validateMeterReadingPacket(validSample);
    expect(validRes.valid).toBe(true);
    expect(validRes.packet?.activePowerW).toBe(1675);

    const invalidRes = validateMeterReadingPacket({
      deviceId: '',
      timestamp: 'not-a-date',
      voltage: 900,
      current: -5,
      activePowerW: 1000,
      powerFactor: 1.5,
      cumulativeKwh: 10,
    });
    expect(invalidRes.valid).toBe(false);
    expect(invalidRes.errors.length).toBeGreaterThanOrEqual(4);
  });

  it('emits 80%, 100%, tariff transition, and projected overrun alerts from real state', () => {
    const opts = {
      sanctionedLoadKw: 2,
      gruhaJyothiEligible: false,
      greenTariffOptIn: false,
      fsaPerUnit: 0,
      includeTrueUpRecovery: false,
      trueUpMonthlyHistoricalKwh: 0,
      trueUpRatePerUnit: 0,
    };
    const bill = calculateCycleBill(192, OFFICIAL_TGSPDCL_DATASET, opts);
    const projected = calculateCycleBill(450, OFFICIAL_TGSPDCL_DATASET, opts);

    const alerts = evaluateBudgetAndTariffAlerts({
      todayKwh: 10, // 83.3% of 12 kWh
      todayCostInr: 80, // 106.7% of Rs 75
      currentBill: bill,
      projectedBill: projected,
      budgets: {
        dailyKwhLimit: 12,
        dailySpendLimitInr: 75,
        monthlySpendLimitInr: 1800,
      },
      sanctionedLoadKw: 2,
      instantLoadW: 2500, // exceeds 2 kW sanctioned load
    });

    const ids = alerts.map((a) => a.id);
    expect(ids).toContain('daily-kwh-80');
    expect(ids).toContain('daily-spend-100');
    expect(ids).toContain('monthly-overrun-projected');
    expect(ids).toContain('tariff-threshold-200');
    expect(ids).toContain('load-above-sanctioned');
  });
});
