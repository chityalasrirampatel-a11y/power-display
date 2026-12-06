export const IST_OFFSET_MS = 330 * 60 * 1000; // UTC+05:30, no DST
export const MS_PER_HOUR = 3_600_000;
export const MS_PER_DAY = 86_400_000;

/**
 * Returns the YYYY-MM-DD calendar date string in Asia/Kolkata (IST) for any UTC epoch ms.
 */
export function getIstDateString(utcMs: number): string {
  const shifted = new Date(utcMs + IST_OFFSET_MS);
  return shifted.toISOString().slice(0, 10);
}

/**
 * Returns the 0..23 hour of day in Asia/Kolkata (IST) for any UTC epoch ms.
 */
export function getIstHour(utcMs: number): number {
  const shifted = new Date(utcMs + IST_OFFSET_MS);
  return shifted.getUTCHours();
}

/**
 * Returns the UTC epoch ms corresponding to 00:00:00.000 IST of the IST day containing utcMs.
 */
export function getIstDayStartMs(utcMs: number): number {
  const wallMs = utcMs + IST_OFFSET_MS;
  const dayStartWall = Math.floor(wallMs / MS_PER_DAY) * MS_PER_DAY;
  return dayStartWall - IST_OFFSET_MS;
}

/**
 * Returns the UTC epoch ms of the next 00:00:00.000 IST boundary strictly after utcMs.
 */
export function getNextIstMidnightMs(utcMs: number): number {
  return getIstDayStartMs(utcMs) + MS_PER_DAY;
}

/**
 * Returns the UTC epoch ms of the next top-of-hour boundary in IST strictly after utcMs.
 */
export function getNextIstHourMs(utcMs: number): number {
  const wallMs = utcMs + IST_OFFSET_MS;
  const nextHourWall = (Math.floor(wallMs / MS_PER_HOUR) + 1) * MS_PER_HOUR;
  return nextHourWall - IST_OFFSET_MS;
}

/**
 * Computes milliseconds remaining until midnight IST.
 */
export function getMsUntilIstMidnight(utcMs: number): number {
  return Math.max(0, getNextIstMidnightMs(utcMs) - utcMs);
}

/**
 * Formats milliseconds into HH:MM:SS.
 */
export function formatDurationHms(durationMs: number): string {
  const totalSec = Math.max(0, Math.floor(durationMs / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Formats a UTC epoch timestamp in IST readable display (DD MMM YYYY, HH:MM:SS IST).
 */
export function formatIstClock(utcMs: number): { dateStr: string; timeStr: string; full: string } {
  const d = new Date(utcMs);
  const timeStr = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(d);

  const dateStr = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);

  return {
    dateStr,
    timeStr,
    full: `${dateStr} · ${timeStr} IST`,
  };
}

/**
 * Given a YYYY-MM-DD IST date string and a day-of-month anchor (1..28),
 * computes the inclusive [startDateIst, endDateIst] billing cycle containing dateIst.
 */
export function computeBillingCycleRange(
  dateIst: string,
  cycleStartDay = 1
): { startDateIst: string; endDateIst: string } {
  const safeDay = Math.max(1, Math.min(28, Math.floor(cycleStartDay)));
  const [yStr, mStr, dStr] = dateIst.split('-');
  const year = Number(yStr);
  const month = Number(mStr); // 1..12
  const day = Number(dStr);

  let startYear = year;
  let startMonth = month;
  if (day < safeDay) {
    startMonth -= 1;
    if (startMonth < 1) {
      startMonth = 12;
      startYear -= 1;
    }
  }

  let endMonth = startMonth + 1;
  let endYear = startYear;
  if (endMonth > 12) {
    endMonth = 1;
    endYear += 1;
  }

  // End date is the day before next cycle start date
  const nextStartUtc = Date.UTC(endYear, endMonth - 1, safeDay);
  const endUtc = nextStartUtc - MS_PER_DAY;
  const endDate = new Date(endUtc);

  const startDateIst = `${String(startYear).padStart(4, '0')}-${String(startMonth).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
  const endDateIst = `${endDate.getUTCFullYear()}-${String(endDate.getUTCMonth() + 1).padStart(2, '0')}-${String(endDate.getUTCDate()).padStart(2, '0')}`;

  return { startDateIst, endDateIst };
}

/**
 * Returns inclusive calendar day count and remaining days (including today) for YYYY-MM-DD strings.
 */
export function getBillingCycleDayStats(
  currentDateIst: string,
  startDateIst: string,
  endDateIst: string
): { totalDays: number; elapsedDays: number; remainingDays: number } {
  const parseUtc = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  const start = parseUtc(startDateIst);
  const end = parseUtc(endDateIst);
  const cur = parseUtc(currentDateIst);

  const totalDays = Math.max(1, Math.round((end - start) / MS_PER_DAY) + 1);
  const clampedCur = Math.min(Math.max(cur, start), end);
  const elapsedDays = Math.max(1, Math.round((clampedCur - start) / MS_PER_DAY) + 1);
  const remainingDays = Math.max(0, Math.round((end - clampedCur) / MS_PER_DAY));
  return { totalDays, elapsedDays, remainingDays };
}

/**
 * Advances a YYYY-MM-DD string by N calendar days.
 */
export function addIstDays(dateIst: string, days: number): string {
  const [y, m, d] = dateIst.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d) + days * MS_PER_DAY);
  return next.toISOString().slice(0, 10);
}
