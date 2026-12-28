import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { LIVE_WINDOW_MS, isLive } from '../src/engines/liveMeter';
import { lookupMeter, type QueryFn } from '../src/engines/meterLookup';
import {
  hashKey,
  keyFromAuthorization,
  readLiveMeter,
  saveReading,
} from '../src/engines/meterReadings';

const DEVICE_KEY = 'device-key-for-tests';
const VIEW_KEY = 'view-key-for-tests';

const db = new PGlite();
const query: QueryFn = async (text, params) =>
  (await db.query<Record<string, unknown>>(text, params as never[])).rows;

const packet = (timestamp: string, cumulativeKwh: number, activePowerW = 1000) => ({
  deviceId: 'PWR-HYD-1001',
  timestamp,
  voltage: 230,
  current: 4.348,
  activePowerW,
  powerFactor: 1,
  cumulativeKwh,
  cycleBillInr: 60,
});

/** Sends a reading at the moment it was taken, as the ESP32 does. */
const send = (timestamp: string, kwh: number, key = DEVICE_KEY) =>
  saveReading(packet(timestamp, kwh), key, Date.parse(timestamp), query);

const live = async (now: string) => {
  const { body } = await readLiveMeter('PWR-HYD-1001', VIEW_KEY, Date.parse(now), query);
  if (!body.ok) throw new Error(body.error);
  return body.meter;
};

beforeAll(async () => {
  await db.exec(readFileSync('db/schema.sql', 'utf8'));
  await query(
    `INSERT INTO meters
       (id, owner_name, area, sanctioned_load_kw, cycle_start_day, device_secret_hash, view_key_hash)
     VALUES ('PWR-HYD-1001', 'Test Person', 'Uppal', 2, 5, $1, $2),
            ('PWR-HYD-1002', 'No Keys', 'Uppal', 2, 1, NULL, NULL)`,
    [hashKey(DEVICE_KEY), hashKey(VIEW_KEY)]
  );
});
beforeEach(() => db.exec('DELETE FROM readings'));
afterAll(() => db.close());

describe('receiving readings from the ESP32', () => {
  it('stores a reading, and stores it once when it is sent twice', async () => {
    expect((await send('2026-12-20T10:00:00+05:30', 5)).status).toBe(200);
    expect((await send('2026-12-20T10:00:00+05:30', 5)).status).toBe(200);
    expect(await query('SELECT cumulative_kwh, watts FROM readings', [])).toEqual([
      { cumulative_kwh: 5, watts: 1000 },
    ]);
  });

  it('refuses a wrong key, a missing key and an unknown meter alike', async () => {
    const at = '2026-12-20T10:00:00+05:30';
    const now = Date.parse(at);
    const refused = { status: 401, body: { ok: false, error: 'wrong_key' } };
    expect(await send(at, 5, 'wrong')).toEqual(refused);
    expect(await send(at, 5, '')).toEqual(refused);
    expect(await send(at, 5, VIEW_KEY)).toEqual(refused);
    for (const deviceId of ['PWR-HYD-1002', 'PWR-HYD-9999']) {
      expect(await saveReading({ ...packet(at, 5), deviceId }, DEVICE_KEY, now, query)).toEqual(
        refused
      );
    }
    expect(await query('SELECT * FROM readings', [])).toEqual([]);
  });

  it('refuses a broken reading, a wrong clock and a total that went down', async () => {
    const now = Date.parse('2026-12-20T10:00:00+05:30');
    expect((await saveReading(null, DEVICE_KEY, now, query)).status).toBe(400);
    for (const wrong of ['2026-12-20T10:10:00+05:30', '2026-12-18T10:00:00+05:30']) {
      const { body } = await saveReading(packet(wrong, 5), DEVICE_KEY, now, query);
      expect(body).toEqual({ ok: false, error: 'wrong_clock' });
    }
    await send('2026-12-20T10:00:00+05:30', 5);
    expect((await send('2026-12-20T10:00:30+05:30', 0.1)).body).toEqual({
      ok: false,
      error: 'reading_went_back',
    });
  });

  it('says so when there is no database', async () => {
    const at = '2026-12-20T10:00:00+05:30';
    expect((await saveReading(packet(at, 5), DEVICE_KEY, Date.parse(at), null)).status).toBe(503);
  });
});

describe('live view', () => {
  it('shows units for today and for the billing month, and matches the public bill', async () => {
    await send('2026-12-04T23:59:30+05:30', 100);
    await send('2026-12-19T23:59:30+05:30', 180);
    await send('2026-12-20T10:00:00+05:30', 183.5);

    const now = '2026-12-20T10:00:20+05:30';
    const meter = await live(now);
    expect(meter.cycleStartIst).toBe('2026-12-05');
    expect(meter.unitsToday).toBeCloseTo(3.5);
    expect(meter.unitsThisCycle).toBeCloseTo(83.5);
    expect(meter.latest?.watts).toBe(1000);
    expect(isLive(meter, Date.parse(now))).toBe(true);
    expect(isLive(meter, Date.parse(now) + LIVE_WINDOW_MS)).toBe(false);

    const { body } = await lookupMeter('PWR-HYD-1001', Date.parse(now), query);
    expect(body.ok && body.meter.unitsThisCycle).toBeCloseTo(meter.unitsThisCycle);
  });

  it('shows no use today when the meter has been silent since yesterday', async () => {
    await send('2026-12-19T09:00:00+05:30', 100);
    await send('2026-12-19T10:00:00+05:30', 101);
    expect((await live('2026-12-20T10:00:00+05:30')).unitsToday).toBe(0);
  });

  it('works before the first reading', async () => {
    const meter = await live('2026-12-20T10:00:00+05:30');
    expect(meter.latest).toBeNull();
    expect(meter.unitsThisCycle).toBe(0);
  });

  it('opens only with the view key', async () => {
    for (const key of ['', 'wrong', DEVICE_KEY]) {
      expect((await readLiveMeter('PWR-HYD-1001', key, Date.now(), query)).status).toBe(401);
    }
  });
});

it('registers a meter with the printed SQL and keys', async () => {
  const out = execFileSync(
    'node',
    ['scripts/register-meter.mjs', 'PWR-HYD-3001', "Asha O'Neil", 'Uppal', '3', '10'],
    { encoding: 'utf8' }
  );
  const deviceKey = /secrets\.h\):\s+(\S+)/.exec(out)?.[1] ?? '';
  const viewKey = /page\):\s+(\S+)/.exec(out)?.[1] ?? '';
  await db.exec(out.slice(out.indexOf('INSERT INTO')));

  const at = '2026-12-20T10:00:00+05:30';
  const reading = { ...packet(at, 1), deviceId: 'PWR-HYD-3001' };
  expect((await saveReading(reading, deviceKey, Date.parse(at), query)).status).toBe(200);
  expect((await readLiveMeter('PWR-HYD-3001', viewKey, Date.parse(at), query)).status).toBe(200);
});

it('reads the key from the Authorization header', () => {
  expect(keyFromAuthorization('Bearer abc')).toBe('abc');
  expect(keyFromAuthorization('Basic abc')).toBe('');
  expect(keyFromAuthorization(null)).toBe('');
});
