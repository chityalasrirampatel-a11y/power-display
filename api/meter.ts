import type { IncomingMessage, ServerResponse } from 'node:http';
import { getQuery } from '../src/engines/database.js';
import { lookupMeter } from '../src/engines/meterLookup.js';

/** GET /api/meter?number=PWR-HYD-1002 */
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const number = new URL(req.url ?? '/', 'http://localhost').searchParams.get('number') ?? '';
  const { status, body } = await lookupMeter(number, Date.now(), getQuery());
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.statusCode = status;
  res.end(JSON.stringify(body));
}
