import { neon } from '@neondatabase/serverless';
import type { QueryFn } from './meterLookup.js';

/** Returns null until a database is connected to the site. */
export function getQuery(): QueryFn | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  const sql = neon(url);
  return async (text, params) => (await sql.query(text, params)) as Record<string, unknown>[];
}
