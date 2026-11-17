/** Qatar is fixed UTC+3 (no DST). */

export const QATAR_TZ = 'Asia/Qatar';
export const QATAR_OFFSET = '+03:00';

const LEGACY_WALL = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/;
const CLOCK = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

/** Instant from stored schedule value: UTC ISO, or legacy Qatar wall `YYYY-MM-DDTHH:mm`. */
export function parseScheduleInstant(value: string): number | null {
  if (LEGACY_WALL.test(value)) {
    const ms = Date.parse(`${value}:00${QATAR_OFFSET}`);
    return Number.isNaN(ms) ? null : ms;
  }
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : ms;
}

/** Qatar calendar date + wall clock → UTC ISO. */
export function qatarLocalToUtcIso(date: string, time: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !CLOCK.test(time)) {
    throw new Error('Invalid Qatar local date/time');
  }
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const [hour, minute] = time.split(':').map(Number) as [number, number];
  return new Date(Date.UTC(year, month - 1, day, hour - 3, minute, 0, 0)).toISOString();
}

/** Stored instant → Qatar local parts for `<input type="date|time">`. */
export function utcToQatarLocal(value: string): { date: string; time: string } {
  const ms = parseScheduleInstant(value);
  if (ms == null) return { date: '', time: '' };
  const parts = qatarParts(new Date(ms));
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
}

/** Qatar calendar date of an instant (YYYY-MM-DD). */
export function qatarDateOf(value: string | Date | number): string {
  const date = value instanceof Date ? value : typeof value === 'number' ? new Date(value) : new Date(parseScheduleInstant(value) ?? Date.parse(value));
  const parts = qatarParts(date);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** Qatar wall clock HH:mm of an instant. */
export function qatarClockOf(value: string | Date | number): string {
  const date = value instanceof Date ? value : typeof value === 'number' ? new Date(value) : new Date(parseScheduleInstant(value) ?? Date.parse(value));
  const parts = qatarParts(date);
  return `${parts.hour}:${parts.minute}`;
}

/** Display: 22 Nov 2026, 3:00 pm (Qatar). */
export function formatQatarDateTime(value: string | Date | number): string {
  const date = asDate(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: QATAR_TZ,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

/** Display: 3:00 pm (Qatar). Accepts full instant or HH:mm wall clock. */
export function formatQatarTime(value: string | Date | number): string {
  if (typeof value === 'string' && CLOCK.test(value)) {
    const [hour, minute] = value.split(':').map(Number) as [number, number];
    const date = new Date(Date.UTC(2000, 0, 1, hour, minute));
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'UTC',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  }
  const date = asDate(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: QATAR_TZ,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

function asDate(value: string | Date | number): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'number') return Number.isNaN(value) ? null : new Date(value);
  const ms = parseScheduleInstant(value) ?? Date.parse(value);
  return Number.isNaN(ms) ? null : new Date(ms);
}

function qatarParts(date: Date) {
  const bag: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat('en-GB', {
    timeZone: QATAR_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)) {
    if (part.type !== 'literal') bag[part.type] = part.value;
  }
  return {
    year: bag.year!,
    month: bag.month!,
    day: bag.day!,
    hour: bag.hour!,
    minute: bag.minute!,
  };
}
