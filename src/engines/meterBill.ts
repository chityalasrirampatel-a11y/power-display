import type { BillCalculationResult, BillingOptions } from '../types/tariff';
import { OFFICIAL_TGSPDCL_DATASET, calculateCycleBill } from './tariffEngine';
import type { MeterLookupResponse, PublicMeter } from './meterLookup';

export interface MeterBill {
  bill: BillCalculationResult;
  dueInr: number;
}

export function meterBillingOptions(sanctionedLoadKw: number): BillingOptions {
  return {
    sanctionedLoadKw,
    gruhaJyothiEligible: false,
    greenTariffOptIn: false,
    fsaPerUnit: OFFICIAL_TGSPDCL_DATASET.statutoryCharges.defaultFsaPerUnit,
    includeTrueUpRecovery: false,
    trueUpMonthlyHistoricalKwh: 0,
    trueUpRatePerUnit: 0,
  };
}

export function calculateMeterBill(
  meter: Pick<PublicMeter, 'unitsThisCycle' | 'sanctionedLoadKw' | 'paidInr'>
): MeterBill {
  const bill = calculateCycleBill(
    meter.unitsThisCycle,
    OFFICIAL_TGSPDCL_DATASET,
    meterBillingOptions(meter.sanctionedLoadKw)
  );
  const dueInr = Math.max(0, Math.round((bill.totalPayableInr - meter.paidInr) * 100) / 100);
  return { bill, dueInr };
}

/** The page a meter's QR code opens. It holds that meter's number and nothing else. */
export function meterBillHash(meterId: string): string {
  return `#pay/${encodeURIComponent(meterId)}`;
}

export function meterBillUrl(meterId: string, origin: string): string {
  return `${origin}/${meterBillHash(meterId)}`;
}

export function meterIdFromHash(hash: string): string | null {
  const match = /^#pay\/(.+)$/.exec(hash);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

export async function fetchMeter(
  number: string,
  signal: AbortSignal
): Promise<MeterLookupResponse> {
  try {
    const res = await fetch(`/api/meter?number=${encodeURIComponent(number)}`, { signal });
    return (await res.json()) as MeterLookupResponse;
  } catch (err) {
    if (signal.aborted) throw err;
    return { ok: false, error: 'unavailable' };
  }
}
