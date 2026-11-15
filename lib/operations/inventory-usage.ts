import type { ClubBooking } from '../infrastructure/store/types';
import type { Operations } from './model';

export function inventoryUsage(ops: Operations, bookings: ClubBooking[], { from = '', to = '' } = {}) {
  const inRange = (date: string) => (!from || date >= from) && (!to || date <= to);
  const byId = new Map(bookings.map(booking => [booking.id, booking]));
  const records = ops.reservations.flatMap(hold => {
    const booking = byId.get(hold.bookingId);
    if (!booking || hold.phase === 'released' || !inRange(booking.date)) return [];
    return hold.items.map(item => ({
      ...item, date: booking.date, ref: booking.id, phase: hold.phase, historical: false,
      used: ['delivered', 'collected', 'returned'].includes(hold.phase),
      inspection: hold.inspection?.find(row => row.sku === item.sku),
    }));
  });
  const imported = (ops.workbookUsage ?? []).filter(row => inRange(row.date)).map(row => ({
    sku: row.sku, quantity: row.units, date: row.date, ref: row.event, phase: 'Workbook', historical: true, used: true, inspection: undefined,
  }));
  const log = [...records, ...imported].sort((a, b) => b.date.localeCompare(a.date) || a.ref.localeCompare(b.ref));
  const summaries = new Map(ops.stock.map(item => [item.sku, { ...item, ordered: 0, used: 0, events: new Set<string>() }]));
  for (const row of log) {
    const item = summaries.get(row.sku);
    if (!item) continue;
    if (!row.historical) item.ordered += row.quantity;
    if (row.used) {
      item.used += row.quantity;
      item.events.add((row.historical ? 'workbook:' : 'booking:') + row.ref);
    }
  }
  return { log, summaries };
}
