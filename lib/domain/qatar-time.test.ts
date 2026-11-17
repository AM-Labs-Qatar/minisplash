import { describe, expect, it } from 'vitest';
import {
  formatQatarDateTime,
  formatQatarTime,
  parseScheduleInstant,
  qatarClockOf,
  qatarDateOf,
  qatarLocalToUtcIso,
  utcToQatarLocal,
} from './qatar-time';

describe('qatar-time', () => {
  it('converts Qatar wall clock to UTC ISO', () => {
    expect(qatarLocalToUtcIso('2026-11-22', '15:00')).toBe('2026-11-22T12:00:00.000Z');
    expect(qatarLocalToUtcIso('2026-11-22', '01:30')).toBe('2026-11-21T22:30:00.000Z');
  });

  it('round-trips UTC ISO through Qatar local parts', () => {
    const iso = qatarLocalToUtcIso('2026-11-22', '15:00');
    expect(utcToQatarLocal(iso)).toEqual({ date: '2026-11-22', time: '15:00' });
    expect(qatarDateOf(iso)).toBe('2026-11-22');
    expect(qatarClockOf(iso)).toBe('15:00');
  });

  it('reads legacy Qatar wall strings as Qatar local', () => {
    const ms = parseScheduleInstant('2026-11-22T15:00');
    expect(ms).toBe(Date.parse('2026-11-22T15:00:00+03:00'));
    expect(utcToQatarLocal('2026-11-22T15:00')).toEqual({ date: '2026-11-22', time: '15:00' });
  });

  it('formats Qatar display in 12-hour clock', () => {
    expect(formatQatarTime('15:00')).toMatch(/3:00\s*pm/i);
    expect(formatQatarTime('2026-11-22T12:00:00.000Z')).toMatch(/3:00\s*pm/i);
    expect(formatQatarDateTime('2026-11-22T12:00:00.000Z')).toMatch(/22\s+Nov\s+2026/i);
    expect(formatQatarDateTime('2026-11-22T12:00:00.000Z')).toMatch(/3:00\s*pm/i);
  });
});
