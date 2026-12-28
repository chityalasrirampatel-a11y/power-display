import { getQuery } from '../src/engines/database.js';
import {
  keyFromAuthorization,
  readLiveMeter,
  saveReading,
} from '../src/engines/meterReadings.js';

const MAX_BODY_CHARS = 2_000;

function reply({ status, body }: { status: number; body: unknown }): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

/** POST /api/readings: the ESP32 sends one reading, with its device key as the bearer token. */
export async function POST(request: Request): Promise<Response> {
  let packet: unknown = null;
  const text = await request.text();
  if (text.length <= MAX_BODY_CHARS) {
    try {
      packet = JSON.parse(text);
    } catch {
      // Left as null, which is refused as an invalid reading.
    }
  }
  const key = keyFromAuthorization(request.headers.get('authorization'));
  return reply(await saveReading(packet, key, Date.now(), getQuery()));
}

/** GET /api/readings?meter=PWR-HYD-1001: live view for the owner, with the view key. */
export async function GET(request: Request): Promise<Response> {
  const number = new URL(request.url).searchParams.get('meter') ?? '';
  const key = keyFromAuthorization(request.headers.get('authorization'));
  return reply(await readLiveMeter(number, key, Date.now(), getQuery()));
}
