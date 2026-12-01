import { type ClubBooking } from '../infrastructure/store/types';
import { requireCondition } from './guard';
import type { Inspection, Operations, Quantity, Reservation, StockItem } from './model';

export function getStock(ops: Operations, sku: string): StockItem {
  const stock = ops.stock.find(item => item.sku === sku);
  requireCondition(stock, `Stock item ${sku} was not found.`);
  return stock;
}

export function isQuantity(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0 && value <= 1000000;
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
  const condition = stock.conditionCounts;
  return stock.quantity - unavailable - reserved - (condition ? condition.damaged + condition.repair + condition.retired : 0);
}

export function inspect(hold: Reservation, ops: Operations, rows: Inspection[]) {
  const equipment = hold.items.filter(row => getStock(ops, row.sku).kind === 'equipment');
  requireCondition(rows.length === equipment.length && new Set(rows.map(row => row.sku)).size === rows.length, 'Inspect every reusable item.');
  for (const row of rows) {
    const expected = equipment.find(item => item.sku === row.sku);
    requireCondition(expected, 'The equipment list changed. Reload the booking and check the items again.');
    const name = getStock(ops, row.sku).name;
    requireCondition([row.quantity, row.damaged, row.missing].every(isQuantity)
      && expected.quantity === row.quantity + row.damaged + row.missing,
      `Check ${name}: ready, damaged and missing must add up to the ${expected.quantity} sent.`);
  }
}
