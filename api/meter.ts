import type { IncomingMessage, ServerResponse } from 'node:http';
import { neon } from '@neondatabase/serverless';
import { lookupMeter, type QueryFn } from '../src/engines/meterLookup.js';

function getQuery(): QueryFn | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  const sql = neon(url);
  return async (text, params) => (await sql.query(text, params)) as Record<string, unknown>[];
}

/** GET /api/meter?number=PWR-HYD-1002 */
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const number = new URL(req.url ?? '/', 'http://localhost').searchParams.get('number') ?? '';
  const { status, body } = await lookupMeter(number, Date.now(), getQuery());
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.statusCode = status;
  res.end(JSON.stringify(body));
}
