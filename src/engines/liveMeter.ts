/** What a meter's owner sees after entering its view key. */
export interface LiveMeter {
  meterId: string;
  sanctionedLoadKw: number;
  cycleStartIst: string;
  cycleEndIst: string;
  unitsToday: number;
  unitsThisCycle: number;
  paidInr: number;
  /** null until the meter sends its first reading. */
  latest: {
    at: string;
    meterReadingKwh: number;
    watts: number;
    volts: number;
    amps: number;
    powerFactor: number;
  } | null;
}

export type LiveMeterResponse =
  | { ok: true; meter: LiveMeter }
  | { ok: false; error: 'invalid_number' | 'wrong_key' | 'no_database' | 'unavailable' };

/** The ESP32 sends every 30 seconds, so three quiet minutes means it is off or offline. */
export const LIVE_WINDOW_MS = 3 * 60_000;

export function isLive(meter: LiveMeter, nowMs: number): boolean {
  return meter.latest !== null && nowMs - Date.parse(meter.latest.at) < LIVE_WINDOW_MS;
}

export async function fetchLiveMeter(
  number: string,
  viewKey: string,
  signal: AbortSignal
): Promise<LiveMeterResponse> {
  try {
    const res = await fetch(`/api/readings?meter=${encodeURIComponent(number)}`, {
      headers: { Authorization: `Bearer ${viewKey}` },
      signal,
    });
    return (await res.json()) as LiveMeterResponse;
  } catch (err) {
    if (signal.aborted) throw err;
    return { ok: false, error: 'unavailable' };
  }
}
