export interface LocalDateParts {
  /** YYYY-MM-DD in user's local timezone */
  localDateStr: string;
  /** UTC midnight Date representing localDateStr for Prisma @db.Date columns */
  localDateUtc: Date;
  /** HH:mm (24h) in user's local timezone */
  localHHMM: string;
}

const HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidHHMM(value: string): boolean {
  return HHMM_REGEX.test(value);
}

export function isValidTimezone(timezone: string): boolean {
  try {
    Intl.DateTimeFormat("en-US", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

export function getLocalDateParts(now: Date, timezone: string): LocalDateParts {
  const safeTz = isValidTimezone(timezone) ? timezone : "Asia/Ho_Chi_Minh";

  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(now);
  const map = new Map(parts.map((p) => [p.type, p.value]));

  const year = map.get("year") ?? "1970";
  const month = map.get("month") ?? "01";
  const day = map.get("day") ?? "01";
  const rawHour = map.get("hour") ?? "00";
  // Some Intl implementations format midnight as "24"
  const hour = rawHour === "24" ? "00" : rawHour;
  const minute = map.get("minute") ?? "00";

  const localDateStr = `${year}-${month}-${day}`;
  const localDateUtc = new Date(`${localDateStr}T00:00:00.000Z`);
  const localHHMM = `${hour}:${minute}`;

  return { localDateStr, localDateUtc, localHHMM };
}

/**
 * Catch-up window: eligible once localHHMM reaches scheduledHHMM up until cutoffHHMM (inclusive).
 * Prevents missed deliveries on brief restarts/cold starts without sending morning lessons at midnight.
 */
export function isWithinDeliveryWindow(
  localHHMM: string,
  scheduledHHMM: string,
  cutoffHHMM: string = "22:00",
): boolean {
  if (!isValidHHMM(localHHMM) || !isValidHHMM(scheduledHHMM) || !isValidHHMM(cutoffHHMM)) {
    return false;
  }
  return localHHMM >= scheduledHHMM && localHHMM <= cutoffHHMM;
}

/**
 * Computes integer calendar days remaining from user's local today until targetDate (UTC date-only).
 */
export function daysUntil(targetDate: Date, now: Date, timezone: string): number {
  const { localDateUtc } = getLocalDateParts(now, timezone);
  const targetUtcMidnight = Date.UTC(
    targetDate.getUTCFullYear(),
    targetDate.getUTCMonth(),
    targetDate.getUTCDate(),
  );
  const diffMs = targetUtcMidnight - localDateUtc.getTime();
  return Math.max(0, Math.round(diffMs / 86_400_000));
}
