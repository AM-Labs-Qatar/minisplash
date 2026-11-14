import { itemKey, parseIsoDate, today } from '../domain/booking';
import { StoreError, type ClubBooking, type ClubState } from '../infrastructure/store/types';
import type { Inspection, Operations, Quantity, Reservation, Schedule, StockItem } from './model';

export function requireCondition(condition: unknown, message: string, status = 400): asserts condition {
  if (!condition) throw new StoreError(message, status);
}

export function getStock(ops: Operations, sku: string): StockItem {
  const stock = ops.stock.find(item => item.sku === sku);
  requireCondition(stock, `Stock item ${sku} was not found.`);
  return stock;
}

export function isQuantity(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0 && value <= 1000000;
}

export function validateSchedule(schedule: Schedule): number[] {
  const format = /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d$/;
  const values = [schedule.eventTime, schedule.delivery, schedule.collection];
  requireCondition(values.every(value => format.test(value) && parseIsoDate(value.slice(0, 10))), 'Enter valid Qatar event, delivery and collection times.');
  const times = values.map(value => Date.parse(value + ':00+03:00'));
  requireCondition(times[1]! <= times[0]! && times[0]! < times[2]!, 'Delivery must be at or before the event, and collection must follow it.');
  requireCondition(times[2]! - times[1]! <= 31 * 86400000, 'A reservation can span at most 31 days.');
  return times;
}

export function demand(booking: ClubBooking, ops: Operations): Quantity[] {
  requireCondition(booking.inventorySources, 'Review the stock quantities for this older booking before confirming.');
  const totals = new Map<string, number>();
  const sources = [{ key: `package:${booking.packageId}`, quantity: 1 }, ...booking.inventorySources];
  for (const source of sources) {
    const recipe = ops.recipes[source.key];
    requireCondition(recipe || source.key.startsWith('package:'), `Add a stock mapping for ${source.key.slice(5)}, or mark it untracked.`);
    for (const row of recipe ?? []) totals.set(row.sku, (totals.get(row.sku) ?? 0) + row.quantity * source.quantity);
  }
  return [...totals].map(([sku, quantity]) => ({ sku, quantity }));
}

function holdWindow(reservation: Reservation, now: number): [number, number] | null {
  if (reservation.phase === 'released') return null;
  if ((reservation.phase === 'delivered' || reservation.phase === 'collected') && now >= reservation.until) {
    return [Math.min(reservation.from, now), Infinity];
  }
  return [reservation.from, reservation.until];
}

export function availableStock(ops: Operations, stock: StockItem, from: number, until: number, now: number, except?: string): number {
  let reserved = 0;
  const events: Array<[number, number]> = [];
  for (const hold of ops.reservations) {
    if (hold.bookingId === except || hold.phase === 'released') continue;
    let quantity = hold.items.find(item => item.sku === stock.sku)?.quantity ?? 0;
    if (!quantity) continue;
    if (stock.kind === 'consumable') {
      if (hold.phase === 'reserved' || hold.phase === 'packed') reserved += quantity;
      continue;
    }
    if (hold.phase === 'returned') quantity = hold.inspection?.find(item => item.sku === stock.sku)?.quantity ?? 0;
    const window = holdWindow(hold, now);
    if (!window || !quantity || window[0] >= until || window[1] <= from) continue;
    events.push([Math.max(from, window[0]), quantity], [Math.min(until, window[1]), -quantity]);
  }
  let active = 0;
  for (const [, delta] of events.sort((left, right) => left[0] - right[0] || left[1] - right[1])) {
    active += delta;
    reserved = Math.max(reserved, active);
  }
  const unavailable = ops.exceptions.reduce((sum, issue) => sum + (issue.sku === stock.sku && !issue.resolved ? issue.quantity : 0), 0);
  return stock.quantity - unavailable - reserved;
}

export function buildReservation(state: ClubState, ops: Operations, booking: ClubBooking, schedule: Schedule, items: Quantity[], now: number): Reservation {
  const [, delivery, collection] = validateSchedule(schedule);
  const from = delivery! - ops.setup * 60000;
  const until = collection! + ops.turnaround * 60000;
  const blockedItems = new Set([...booking.items ?? [], ...items.map(row => itemKey(getStock(ops, row.sku).name))]);
  for (let day = Date.parse(today(new Date(from))); day <= Date.parse(today(new Date(until - 1))); day += 86400000) {
    const date = new Date(day).toISOString().slice(0, 10);
    const legacyCollision = state.bookings.some(other => other.id !== booking.id && other.date === date &&
      other.status === 'Confirmed' && !ops.reservations.some(hold => hold.bookingId === other.id && hold.phase !== 'released') &&
      (!other.items || other.items.some(item => blockedItems.has(item))));
    requireCondition(!legacyCollision, `An older confirmed booking overlaps this stock on ${date}. Schedule that booking to review its reservation.`, 409);
    const block = state.daily[date];
    const closed = state.blocks.some(entry => entry.date === date) || block?.packages?.includes(booking.packageId);
    requireCondition(!closed && !block?.items?.some(item => blockedItems.has(item)), `Staff availability blocks this reservation on ${date}.`, 409);
  }
  for (const row of items) {
    const stock = getStock(ops, row.sku);
    requireCondition(isQuantity(row.quantity) && row.quantity > 0, 'Enter valid reservation quantities.');
    requireCondition(availableStock(ops, stock, from, until, now, booking.id) >= row.quantity, `Insufficient available stock for ${stock.name}.`, 409);
  }
  return { bookingId: booking.id, from, until, turnaround: ops.turnaround, phase: 'reserved', items };
}

export function inspect(hold: Reservation, ops: Operations, rows: Inspection[]) {
  const equipment = hold.items.filter(row => getStock(ops, row.sku).kind === 'equipment');
  requireCondition(rows.length === equipment.length && new Set(rows.map(row => row.sku)).size === rows.length, 'Inspect every reusable item.');
  for (const row of rows) {
    const expected = equipment.find(item => item.sku === row.sku);
    requireCondition([row.quantity, row.damaged, row.missing].every(isQuantity) && expected?.quantity === row.quantity + row.damaged + row.missing, `Return quantities for ${row.sku} must add up to the amount dispatched.`);
  }
}
