import { today, type AppState } from '../domain/booking';
import type { ClubState } from '../infrastructure/store/types';
import type { Operations, Schedule } from './model';
import { availableStock } from './stock';

const dayMs = 86_400_000;

export function bookingDaySchedule(date: string, time = '12:00'): Schedule {
  const tomorrow = new Date(Date.parse(date) + dayMs).toISOString().slice(0, 10);
  return { eventTime: date + 'T' + time, delivery: date + 'T00:00', collection: tomorrow + 'T00:00' };
}

export function customerStock(state: ClubState, now = Date.now()): AppState['stockBlocks'] {
  const ops = state.operations;
  if (!ops?.workbookUsage) return undefined;
  const setup = ops.setup * 60_000;
  const cleaning = ops.turnaround * 60_000;
  const currentDay = today(new Date(now));

  function unavailable(from: number, until: number) {
    const counts = new Map(ops!.stock.map(item => [item.sku, availableStock(ops!, item, from, until, now)]));
    return Object.entries(ops!.recipes).filter(([, parts]) => parts.some(part => (counts.get(part.sku) ?? 0) < part.quantity)).map(([source]) => source);
  }

  const dates = new Set<string>();
  function addDates(ops: Operations) {
    for (const hold of ops.reservations) {
      if (hold.phase === 'released') continue;
      const start = today(new Date(hold.from - cleaning));
      const last = today(new Date(hold.until + setup));
      for (let day = Math.max(Date.parse(start), Date.parse(currentDay)); day <= Date.parse(last); day += dayMs) {
        dates.add(new Date(day).toISOString().slice(0, 10));
      }
    }
  }
  addDates(ops);
  const days = Object.fromEntries([...dates].map(date => {
    const start = Date.parse(date + 'T00:00:00+03:00');
    return [date, unavailable(start - setup, start + dayMs + cleaning)];
  }));
  return { baseline: unavailable(Number.MAX_SAFE_INTEGER - 1, Number.MAX_SAFE_INTEGER), days };
}
