export const DEFAULT_TZ = process.env.STORE_TIMEZONE || 'Australia/Canberra';

export function formatStoreDateTime(date: Date | string, tz = DEFAULT_TZ): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('en-AU', {
    timeZone: tz,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

export function formatStoreTime(date: Date | string, tz = DEFAULT_TZ): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('en-AU', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

export function formatStoreDate(date: Date | string, tz = DEFAULT_TZ): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('en-AU', {
    timeZone: tz,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatStoreTimeWithSeconds(date: Date | string, tz = DEFAULT_TZ): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('en-AU', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(d);
}

/** YYYYMMDD key in store timezone for daily order counters. */
export function getStoreDateKey(date = new Date(), tz = DEFAULT_TZ): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}${m}${d}`;
}

export function minutesSince(date: Date | string): number {
  const d = typeof date === 'string' ? new Date(date) : date;
  return Math.max(0, Math.floor((Date.now() - d.getTime()) / 60000));
}

function getTzParts(date: Date, tz: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const rawHour = parts.find((p) => p.type === 'hour')?.value ?? '00';
  return {
    year: parts.find((p) => p.type === 'year')?.value ?? '2026',
    month: parts.find((p) => p.type === 'month')?.value ?? '01',
    day: parts.find((p) => p.type === 'day')?.value ?? '01',
    hour: rawHour === '24' ? '00' : rawHour,
    minute: parts.find((p) => p.type === 'minute')?.value ?? '00',
    second: parts.find((p) => p.type === 'second')?.value ?? '00',
  };
}

function getTzOffsetMs(utcMs: number, tz: string): number {
  const p = getTzParts(new Date(utcMs), tz);
  const asUtcMs = Date.UTC(
    Number(p.year),
    Number(p.month) - 1,
    Number(p.day),
    Number(p.hour),
    Number(p.minute),
    Number(p.second)
  );
  // Truncate input ms to whole seconds so millisecond drift doesn't skew the offset
  return asUtcMs - Math.floor(utcMs / 1000) * 1000;
}

/**
 * Formats a Date or ISO string into "YYYY-MM-DDTHH:mm" in the specified IANA timezone
 * for use in HTML5 `<input type="datetime-local">` controls.
 */
export function formatDateTimeLocalInTz(date: Date | string, tz = DEFAULT_TZ): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '';
  const p = getTzParts(d, tz);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/**
 * Parses a "YYYY-MM-DDTHH:mm" (or ":ss") string interpreted as wall-clock time
 * in the specified IANA timezone into a UTC Date. Uses two-pass offset refinement
 * so DST transitions resolve accurately without external dependencies.
 */
export function parseDateTimeLocalInTz(value: string, tz = DEFAULT_TZ): Date | null {
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] ? Number(match[6]) : 0;

  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    return null;
  }

  // Reject impossible calendar dates like 2026-02-30
  const calendarCheck = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (
    calendarCheck.getUTCFullYear() !== year ||
    calendarCheck.getUTCMonth() !== month - 1 ||
    calendarCheck.getUTCDate() !== day
  ) {
    return null;
  }

  const targetUtcMs = calendarCheck.getTime();
  const guess1 = targetUtcMs - getTzOffsetMs(targetUtcMs, tz);
  const guess2 = targetUtcMs - getTzOffsetMs(guess1, tz);
  const result = new Date(guess2);
  return Number.isNaN(result.getTime()) ? null : result;
}

/**
 * Parses a scheduled order date/time input safely:
 * - Bare "YYYY-MM-DDTHH:mm(:ss)" strings are interpreted in the store timezone (Canberra).
 * - Full ISO strings containing a timezone offset or trailing "Z" are parsed directly.
 */
export function parseScheduledDateTimeInput(value: string, tz = DEFAULT_TZ): Date | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(trimmed)) {
    return parseDateTimeLocalInTz(trimmed, tz);
  }
  const d = new Date(trimmed);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Returns the UTC Date corresponding to 00:00:00 local time on the store's current day. */
export function getStoreStartOfDay(date: Date = new Date(), tz = DEFAULT_TZ): Date {
  const p = getTzParts(date, tz);
  return parseDateTimeLocalInTz(`${p.year}-${p.month}-${p.day}T00:00:00`, tz) ?? new Date(date);
}

/** Returns milliseconds until the next occurrence of hour:minute in the store timezone. */
export function msUntilStoreHour(
  hour: number,
  minute = 0,
  tz = DEFAULT_TZ,
  now: Date = new Date()
): number {
  const pad = (n: number) => String(n).padStart(2, '0');
  const p = getTzParts(now, tz);
  const targetToday = parseDateTimeLocalInTz(
    `${p.year}-${p.month}-${p.day}T${pad(hour)}:${pad(minute)}:00`,
    tz
  );
  if (targetToday && targetToday.getTime() > now.getTime()) {
    return targetToday.getTime() - now.getTime();
  }
  // Advance calendar date by 1 day in UTC safely, then resolve local wall-clock time (DST-safe)
  const tomorrowCal = new Date(Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day) + 1));
  const ty = tomorrowCal.getUTCFullYear();
  const tm = pad(tomorrowCal.getUTCMonth() + 1);
  const td = pad(tomorrowCal.getUTCDate());
  const targetTomorrow = parseDateTimeLocalInTz(`${ty}-${tm}-${td}T${pad(hour)}:${pad(minute)}:00`, tz);
  if (targetTomorrow) {
    return Math.max(1000, targetTomorrow.getTime() - now.getTime());
  }
  return 24 * 60 * 60 * 1000;
}

/**
 * Formats a Date or ISO string into "YYYY-MM-DDTHH:mm" in the browser's local timezone
 * so HTML5 `<input type="datetime-local">` `min` / value attributes match `new Date(val)`.
 */
export function formatDateTimeLocalBrowser(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
