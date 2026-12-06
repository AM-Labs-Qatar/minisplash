import { isInsuranceLine, itemKey, today } from '../domain/booking';
import type { ClubBooking, ClubState } from '../infrastructure/store/types';
import { bookingDaySchedule } from './customer-stock';
import { buildReservation } from './fulfillment';
import { requireCondition } from './guard';
import type { Invoice, Operations, Reservation } from './model';
import { demand } from './stock';

export type BookingAmendment = {
  type: 'amend-booking';
  bookingId: string;
  replace: string;
  add: string;
  quantity: number;
  priceChange: number;
};

export function amendBooking(
  state: ClubState, ops: Operations, booking: ClubBooking, hold: Reservation | undefined,
  invoice: Invoice | undefined, command: BookingAmendment, now: number,
): string {
  requireCondition(['Requested', 'Confirmed'].includes(booking.status) && (!hold || hold.phase === 'reserved'),
    'Edit the items before packing starts.', 409);
  requireCondition(booking.date >= today(new Date(now)), 'Past bookings cannot be edited.', 409);
  requireCondition(!booking.inventoryOverride && booking.inventorySources && booking.lines,
    'This booking needs its original item list and stock mappings before it can be edited.', 409);
  requireCondition(!invoice || invoice.entries.some(entry => entry.type === 'payment' || entry.type === 'void') ||
    !['Pending', 'Awaiting payment'].includes(booking.payment ?? ''),
    'Finish the pending payment before editing this booking.', 409);
  const { replace, add, quantity, priceChange } = command;
  const recipe = Object.hasOwn(ops.recipes, 'item:' + add) ? ops.recipes['item:' + add] : undefined;
  requireCondition(add || replace, 'Choose an item to add or remove.');
  requireCondition(!add || (add !== replace && recipe &&
    recipe.every(part => ops.stock.some(stock => stock.sku === part.sku && !stock.archived))),
    'Choose a different active item with a stock mapping.');
  requireCondition(Number.isSafeInteger(quantity) && quantity >= 1 && quantity <= 100 &&
    Number.isSafeInteger(priceChange) && Math.abs(priceChange) <= 10_000_000, 'Enter a valid quantity and price adjustment.');

  const totals = new Map<string, number>();
  for (const row of booking.inventorySources) totals.set(row.key, (totals.get(row.key) ?? 0) + row.quantity);
  if (replace) {
    const oldKey = 'item:' + replace;
    const previous = totals.get(oldKey) ?? 0;
    requireCondition(previous >= quantity, 'This booking does not have that many of the item to replace.');
    totals.set(oldKey, previous - quantity);
  }
  if (add) {
    const newKey = 'item:' + add;
    totals.set(newKey, (totals.get(newKey) ?? 0) + quantity);
  }
  const sources = [...totals].filter(([, count]) => count > 0).map(([key, count]) => ({ key, quantity: count }));
  const planned = { ...booking, inventorySources: sources, items: [...new Set(sources.map(row => itemKey(row.key.slice(5))))] };
  const updatedHold = buildReservation(state, ops, planned, booking.schedule ?? bookingDaySchedule(booking.date, booking.eventTime), demand(planned, ops), now);

  const description = add && replace ? `Replaced ${quantity} × ${replace} with ${add}`
    : add ? `Added ${quantity} × ${add}` : `Removed ${quantity} × ${replace}`;
  const line = { name: 'Booking change: ' + description, amount: priceChange / 100 };
  const lines = [...booking.lines, line];
  const total = lines.reduce((sum, row) => sum + Math.round((row.amount ?? 0) * 100), 0);
  const insurance = lines.filter(isInsuranceLine).reduce((sum, row) => sum + Math.round((row.amount ?? 0) * 100), 0);
  requireCondition(total >= insurance, 'The price adjustment cannot reduce the total below the insurance charge.');
  if (invoice && !invoice.entries.some(entry => entry.type === 'void')) {
    const credits = invoice.entries.filter(entry => entry.type === 'credit').reduce((sum, entry) => sum + entry.amount, 0);
    requireCondition(total >= credits, 'The revised total cannot be lower than credits already issued.', 409);
    invoice.lines = lines;
    invoice.total = total;
    invoice.selections = [...invoice.selections, 'Booking changes: ' + description];
  }
  if (hold) Object.assign(hold, updatedHold);
  else if (booking.status === 'Confirmed') ops.reservations.push(updatedHold);
  Object.assign(booking, planned, { lines, quote: total / 100, chosen: [...booking.chosen ?? [], 'Booking changes: ' + description] });
  return description;
}
