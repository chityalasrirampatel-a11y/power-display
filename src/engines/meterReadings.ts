import { createHash, timingSafeEqual } from 'node:crypto';
import type { LiveMeter, LiveMeterResponse } from './liveMeter.js';
import { validateMeterReadingPacket } from './iotAdapter.js';
import { normalizeMeterId, type QueryFn } from './meterLookup.js';
import { computeBillingCycleRange, getIstDateString } from './timeEngine.js';

// The meter only sends current readings, so a far-off time means its clock is wrong.
const MAX_CLOCK_AHEAD_MS = 5 * 60_000;
const MAX_READING_AGE_MS = 24 * 3_600_000;

export type SaveReadingResponse =
  | { ok: true }
  | {
      ok: false;
      error: 'invalid_reading' | 'wrong_clock' | 'wrong_key' | 'reading_went_back' | 'unavailable';
      details?: string[];
    };

/** The database keeps only this hash. Keys are long random strings, so a plain SHA-256 is enough. */
export function hashKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

export function keyFromAuthorization(header: string | null): string {
  return /^Bearer (\S+)$/.exec(header ?? '')?.[1] ?? '';
}

function keyMatches(key: string, storedHash: unknown): boolean {
  if (!key || typeof storedHash !== 'string') return false;
  const given = Buffer.from(hashKey(key));
  const stored = Buffer.from(storedHash);
  return given.length === stored.length && timingSafeEqual(given, stored);
}

/** Stores one reading from an ESP32. `key` is the meter's device key. */
export async function saveReading(
  raw: unknown,
  key: string,
  nowMs: number,
  query: QueryFn | null
): Promise<{ status: number; body: SaveReadingResponse }> {
  const { packet, errors } = validateMeterReadingPacket(raw);
  const meterId = packet ? normalizeMeterId(packet.deviceId) : null;
  if (!packet || !meterId) {
    return { status: 400, body: { ok: false, error: 'invalid_reading', details: errors } };
  }
  const readingMs = Date.parse(packet.timestamp);
  if (readingMs > nowMs + MAX_CLOCK_AHEAD_MS || readingMs < nowMs - MAX_READING_AGE_MS) {
    return { status: 400, body: { ok: false, error: 'wrong_clock' } };
  }
  if (!query) return { status: 503, body: { ok: false, error: 'unavailable' } };

  try {
    const readingAt = new Date(readingMs).toISOString();
    const [meter] = await query(
      `SELECT device_secret_hash,
         (SELECT cumulative_kwh FROM readings
            WHERE meter_id = id AND reading_at < $2::timestamptz
            ORDER BY reading_at DESC LIMIT 1) AS previous_kwh
       FROM meters WHERE id = $1`,
      [meterId, readingAt]
    );
    // An unknown meter gets the same answer as a wrong key.
    if (!meter || !keyMatches(key, meter.device_secret_hash)) {
      return { status: 401, body: { ok: false, error: 'wrong_key' } };
    }
    // A meter's total never goes down. If it does, the ESP32's memory was erased, and storing
    // the reading would make the bill wrong.
    if (meter.previous_kwh !== null && packet.cumulativeKwh < Number(meter.previous_kwh)) {
      return { status: 409, body: { ok: false, error: 'reading_went_back' } };
    }
    await query(
      `INSERT INTO readings
         (meter_id, reading_at, cumulative_kwh, watts, volts, amps, power_factor)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (meter_id, reading_at) DO NOTHING`,
      [
        meterId,
        readingAt,
        packet.cumulativeKwh,
        packet.activePowerW,
        packet.voltage,
        packet.current,
        packet.powerFactor,
      ]
    );
    return { status: 200, body: { ok: true } };
  } catch (err) {
    console.error('Saving a reading failed', err);
    return { status: 503, body: { ok: false, error: 'unavailable' } };
  }
}

/** The owner's private view: live power and today's use. `key` is the meter's view key. */
export async function readLiveMeter(
  rawNumber: string,
  key: string,
  nowMs: number,
  query: QueryFn | null
): Promise<{ status: number; body: LiveMeterResponse }> {
  const meterId = normalizeMeterId(rawNumber);
  if (!meterId) return { status: 400, body: { ok: false, error: 'invalid_number' } };
  if (!query) return { status: 503, body: { ok: false, error: 'no_database' } };

  try {
    const [row] = await query(
      'SELECT id, sanctioned_load_kw, cycle_start_day, view_key_hash FROM meters WHERE id = $1',
      [meterId]
    );
    if (!row || !keyMatches(key, row.view_key_hash)) {
      return { status: 401, body: { ok: false, error: 'wrong_key' } };
    }

    const today = getIstDateString(nowMs);
    const cycle = computeBillingCycleRange(today, Number(row.cycle_start_day));
    const cycleStart = `${cycle.startDateIst}T00:00:00+05:30`;
    const [latest] = await query(
      `SELECT reading_at, cumulative_kwh, watts, volts, amps, power_factor
       FROM readings WHERE meter_id = $1 ORDER BY reading_at DESC LIMIT 1`,
      [meterId]
    );
    const [paid] = await query(
      `SELECT COALESCE(SUM(amount_inr), 0) AS paid_inr FROM payments
       WHERE meter_id = $1 AND paid_at >= $2::timestamptz`,
      [meterId, cycleStart]
    );

    const latestKwh = Number(latest?.cumulative_kwh ?? 0);
    // Same rule as the bill lookup: count from the last reading before the period, or from the
    // first one in it when the meter is new.
    const unitsSince = async (start: string) => {
      const [opening] = await query(
        `SELECT COALESCE(
           (SELECT cumulative_kwh FROM readings WHERE meter_id = $1 AND reading_at < $2::timestamptz
              ORDER BY reading_at DESC LIMIT 1),
           (SELECT cumulative_kwh FROM readings WHERE meter_id = $1 AND reading_at >= $2::timestamptz
              ORDER BY reading_at ASC LIMIT 1)
         ) AS kwh`,
        [meterId, start]
      );
      return Math.max(0, latestKwh - Number(opening?.kwh ?? latestKwh));
    };

    const meter: LiveMeter = {
      meterId,
      sanctionedLoadKw: Number(row.sanctioned_load_kw),
      cycleStartIst: cycle.startDateIst,
      cycleEndIst: cycle.endDateIst,
      unitsToday: await unitsSince(`${today}T00:00:00+05:30`),
      unitsThisCycle: await unitsSince(cycleStart),
      paidInr: Number(paid?.paid_inr ?? 0),
      latest: latest
        ? {
            at: new Date(latest.reading_at as string | Date).toISOString(),
            meterReadingKwh: latestKwh,
            watts: Number(latest.watts ?? 0),
            volts: Number(latest.volts ?? 0),
            amps: Number(latest.amps ?? 0),
            powerFactor: Number(latest.power_factor ?? 0),
          }
        : null,
    };
    return { status: 200, body: { ok: true, meter } };
  } catch (err) {
    console.error('Reading a live meter failed', err);
    return { status: 503, body: { ok: false, error: 'unavailable' } };
  }
}
