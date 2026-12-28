import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SAMPLE_HOMES } from '../src/data/sampleHomes';
import { lookupMeter, maskName, normalizeMeterId, type QueryFn } from '../src/engines/meterLookup';

const NOW = Date.parse('2026-12-20T10:00:00+05:30');

describe('meter number lookup with sample homes', () => {
  it('finds each of the ten homes by its own number only', async () => {
    expect(new Set(SAMPLE_HOMES.map((h) => h.meterId)).size).toBe(10);
    for (const home of SAMPLE_HOMES) {
      const { status, body } = await lookupMeter(home.meterId.toLowerCase(), NOW, null);
      expect(status).toBe(200);
      if (!body.ok) throw new Error(body.error);
      expect(body.source).toBe('sample');
      expect(body.meter.meterId).toBe(home.meterId);
      expect(body.meter.unitsThisCycle).toBe(home.unitsThisCycle);
      expect(JSON.stringify(body)).not.toContain(home.ownerName);
    }
  });

  it('separates a badly typed number from one that does not exist', async () => {
    expect((await lookupMeter('12', NOW, null)).body).toEqual({ ok: false, error: 'invalid_number' });
    expect((await lookupMeter('PWR-HYD-9999', NOW, null)).status).toBe(404);
    expect(normalizeMeterId(' pwr hyd 1002 ')).toBe('PWR-HYD-1002');
  });

  it('masks names', () => {
    expect(maskName('Lakshmi Devi')).toBe('La***** D***');
    expect(maskName('Om')).toBe('O*');
  });
});

describe('meter number lookup with the database', () => {
  const db = new PGlite();
  const query: QueryFn = async (text, params) =>
    (await db.query<Record<string, unknown>>(text, params as never[])).rows;

  beforeAll(async () => {
    await db.exec(readFileSync('db/schema.sql', 'utf8'));
    await db.exec(`
      INSERT INTO meters (id, owner_name, area, sanctioned_load_kw, cycle_start_day) VALUES
        ('PWR-HYD-2001', 'Test Person', 'Uppal', 2, 5),
        ('PWR-HYD-2002', 'Other Person', 'Uppal', 2, 1),
        ('PWR-HYD-2003', 'Silent Meter', 'Uppal', 2, 1);
      INSERT INTO readings (meter_id, reading_at, cumulative_kwh) VALUES
        ('PWR-HYD-2001', '2026-12-04T23:59:00+05:30', 500),
        ('PWR-HYD-2001', '2026-12-05T00:01:00+05:30', 500.5),
        ('PWR-HYD-2001', '2026-12-20T09:00:00+05:30', 620),
        ('PWR-HYD-2002', '2026-12-10T09:00:00+05:30', 30),
        ('PWR-HYD-2002', '2026-12-12T09:00:00+05:30', 42);
      INSERT INTO payments (meter_id, amount_inr, provider_ref, paid_at) VALUES
        ('PWR-HYD-2001', 900, 'last-cycle', '2026-12-04T12:00:00+05:30'),
        ('PWR-HYD-2001', 150.50, 'this-cycle', '2026-12-10T12:00:00+05:30');
    `);
  });
  afterAll(() => db.close());

  const find = async (id: string) => {
    const { body } = await lookupMeter(id, NOW, query);
    if (!body.ok) throw new Error(body.error);
    return body;
  };

  it("counts units and payments from the start of the meter's own billing cycle", async () => {
    const { source, meter } = await find('PWR-HYD-2001');
    expect(source).toBe('live');
    expect(meter.cycleStartIst).toBe('2026-12-05');
    expect(meter.unitsThisCycle).toBe(120);
    expect(meter.paidInr).toBe(150.5);
    expect(meter.lastReadingAt).toBe('2026-12-20T03:30:00.000Z');
  });

  it('starts from the first reading when a meter is installed mid-cycle', async () => {
    expect((await find('PWR-HYD-2002')).meter.unitsThisCycle).toBe(12);
  });

  it('shows a registered meter that has not sent a reading yet', async () => {
    const { meter } = await find('PWR-HYD-2003');
    expect(meter.unitsThisCycle).toBe(0);
    expect(meter.lastReadingAt).toBeNull();
  });

  it('reports a database failure instead of showing a wrong bill', async () => {
    const { status, body } = await lookupMeter('PWR-HYD-1002', NOW, async () => {
      throw new Error('down');
    });
    expect(status).toBe(503);
    expect(body).toEqual({ ok: false, error: 'unavailable' });
  });
});
