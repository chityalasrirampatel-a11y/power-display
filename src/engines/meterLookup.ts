import { SAMPLE_HOMES } from '../data/sampleHomes.js';
import { computeBillingCycleRange, getIstDateString } from './timeEngine.js';

/** What anyone who types a meter number is allowed to see. */
export interface PublicMeter {
  meterId: string;
  maskedName: string;
  area: string;
  sanctionedLoadKw: number;
  cycleStartIst: string;
  cycleEndIst: string;
  unitsThisCycle: number;
  meterReadingKwh: number;
  /** ISO time of the latest reading, or null for sample homes and meters with no reading yet. */
  lastReadingAt: string | null;
  paidInr: number;
}

export type MeterSource = 'sample' | 'live';

export type MeterLookupResponse =
  | { ok: true; source: MeterSource; meter: PublicMeter }
  | { ok: false; error: 'invalid_number' | 'not_found' | 'unavailable' };

/** Runs one parameterised SQL query and returns its rows. */
export type QueryFn = (text: string, params: unknown[]) => Promise<Record<string, unknown>[]>;

/** Returns the clean meter number, or null when it cannot be one. */
export function normalizeMeterId(raw: string): string | null {
  const id = raw.trim().toUpperCase().replace(/\s+/g, '-');
  return /^[A-Z0-9-]{4,24}$/.test(id) ? id : null;
}

/** "Lakshmi Devi" becomes "La***** D***": enough to recognise your own home, not a stranger's. */
export function maskName(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part, index) => {
      const chars = Array.from(part);
      const shown = index === 0 && chars.length > 3 ? 2 : 1;
      return chars.slice(0, shown).join('') + '*'.repeat(Math.max(1, chars.length - shown));
    })
    .join(' ');
}

export function lookupSampleMeter(meterId: string, nowMs: number): PublicMeter | null {
  const home = SAMPLE_HOMES.find((h) => h.meterId === meterId);
  if (!home) return null;
  const cycle = computeBillingCycleRange(getIstDateString(nowMs), 1);
  return {
    meterId: home.meterId,
    maskedName: maskName(home.ownerName),
    area: home.area,
    sanctionedLoadKw: home.sanctionedLoadKw,
    cycleStartIst: cycle.startDateIst,
    cycleEndIst: cycle.endDateIst,
    unitsThisCycle: home.unitsThisCycle,
    meterReadingKwh: home.meterReadingKwh,
    lastReadingAt: null,
    paidInr: 0,
  };
}

/** Tables are in db/schema.sql. */
export async function lookupStoredMeter(
  query: QueryFn,
  meterId: string,
  nowMs: number
): Promise<PublicMeter | null> {
  const [row] = await query(
    'SELECT id, owner_name, area, sanctioned_load_kw, cycle_start_day FROM meters WHERE id = $1',
    [meterId]
  );
  if (!row) return null;

  const cycle = computeBillingCycleRange(getIstDateString(nowMs), Number(row.cycle_start_day));
  const cycleStart = `${cycle.startDateIst}T00:00:00+05:30`;

  // Units used = latest reading minus the reading the cycle opened with. A meter installed
  // part-way through a cycle has no earlier reading, so its first one is the starting point.
  const [usage] = await query(
    `SELECT
       (SELECT cumulative_kwh FROM readings WHERE meter_id = $1
          ORDER BY reading_at DESC LIMIT 1) AS latest_kwh,
       (SELECT reading_at FROM readings WHERE meter_id = $1
          ORDER BY reading_at DESC LIMIT 1) AS latest_at,
       COALESCE(
         (SELECT cumulative_kwh FROM readings WHERE meter_id = $1 AND reading_at < $2::timestamptz
            ORDER BY reading_at DESC LIMIT 1),
         (SELECT cumulative_kwh FROM readings WHERE meter_id = $1 AND reading_at >= $2::timestamptz
            ORDER BY reading_at ASC LIMIT 1)
       ) AS opening_kwh,
       (SELECT COALESCE(SUM(amount_inr), 0) FROM payments
          WHERE meter_id = $1 AND paid_at >= $2::timestamptz) AS paid_inr`,
    [meterId, cycleStart]
  );

  const latest = Number(usage?.latest_kwh ?? 0);
  const opening = Number(usage?.opening_kwh ?? 0);
  const latestAt = usage?.latest_at ? new Date(usage.latest_at as string | Date) : null;

  return {
    meterId: String(row.id),
    maskedName: maskName(String(row.owner_name)),
    area: String(row.area),
    sanctionedLoadKw: Number(row.sanctioned_load_kw),
    cycleStartIst: cycle.startDateIst,
    cycleEndIst: cycle.endDateIst,
    unitsThisCycle: Math.max(0, latest - opening),
    meterReadingKwh: latest,
    lastReadingAt: latestAt ? latestAt.toISOString() : null,
    paidInr: Number(usage?.paid_inr ?? 0),
  };
}

/** Uses the database when there is one, and the sample homes when there is not. */
export async function lookupMeter(
  rawNumber: string,
  nowMs: number,
  query: QueryFn | null
): Promise<{ status: number; body: MeterLookupResponse }> {
  const meterId = normalizeMeterId(rawNumber);
  if (!meterId) return { status: 400, body: { ok: false, error: 'invalid_number' } };
  try {
    if (query) {
      const stored = await lookupStoredMeter(query, meterId, nowMs);
      if (stored) return { status: 200, body: { ok: true, source: 'live', meter: stored } };
    }
    const sample = lookupSampleMeter(meterId, nowMs);
    if (sample) return { status: 200, body: { ok: true, source: 'sample', meter: sample } };
    return { status: 404, body: { ok: false, error: 'not_found' } };
  } catch (err) {
    console.error('Meter lookup failed', err);
    return { status: 503, body: { ok: false, error: 'unavailable' } };
  }
}
