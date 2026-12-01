import { parseIsoDate, today } from '../domain/booking';
import { qatarClockOf, qatarDateOf } from '../domain/qatar-time';
import type { ClubBooking, ClubState } from '../infrastructure/store/types';
import { onsiteLabels, onsiteSteps, type OnsiteStep } from './evidence';
import { buildReservation, validateSchedule } from './fulfillment';
import { requireCondition } from './guard';
import type { Inspection, Operations, Quantity, Reservation, Schedule } from './model';
import { availableStock, demand, getStock, inspect, isQuantity } from './stock';

export type FulfillmentCommand =
  | { type: 'buffers'; setup: number; turnaround: number }
  | { type: 'schedule'; bookingId: string; schedule: Schedule; items?: Quantity[]; recalculate?: boolean }
  | { type: 'confirm'; bookingId: string }
  | { type: 'cancel' | 'complete'; bookingId: string }
  | { type: 'fulfil'; bookingId: string; phase: 'packed'; packedSkus: string[] }
  | { type: 'fulfil'; bookingId: string; phase: 'delivered' | 'collected'; collectedSkus?: string[] }
  | { type: 'onsite'; bookingId: string; step: OnsiteStep; remark?: string; remarkSku?: string; photoHash?: string; photoCount?: number }
  | { type: 'remark'; bookingId: string; text: string; photoHash?: string; photoCount?: number }
  | { type: 'return'; bookingId: string; items: Inspection[] };

function editable(booking: ClubBooking | undefined): ClubBooking {
  requireCondition(booking && ['Requested', 'Confirmed'].includes(booking.status), 'This booking cannot be changed.', 409);
  return booking;
}

function validateRows(items: Quantity[]) {
  requireCondition(items.length <= 150 && new Set(items.map(row => row.sku)).size === items.length && items.every(row => isQuantity(row.quantity) && row.quantity > 0), 'Enter one positive quantity per SKU.');
}

export function applyFulfillmentCommand(
  next: ClubState,
  ops: Operations,
  command: FulfillmentCommand & { id: string },
  booking: ClubBooking | undefined,
  hold: Reservation | undefined,
  actor: string,
  at: string,
  now: number,
  bookingId?: string,
): string {
  switch (command.type) {
    case 'buffers':
      requireCondition([command.setup, command.turnaround].every(value => isQuantity(value) && value <= 1440), 'Enter buffers between 0 and 1,440 minutes.');
      ops.setup = command.setup;
      ops.turnaround = command.turnaround;
      return 'Updated setup and turnaround buffers for future reservations';
    case 'schedule': {
      const order = editable(booking);
      requireCondition(!hold || hold.phase === 'reserved', 'Unpack or complete fulfillment before changing this reservation.', 409);
      const [eventTime] = validateSchedule(command.schedule);
      const date = qatarDateOf(eventTime);
      requireCondition(parseIsoDate(date) && date >= today(new Date(now)), 'Choose a current or future event date.');
      const planned = { ...order, date, eventTime: qatarClockOf(eventTime), schedule: command.schedule };
      validateRows(command.items ?? []);
      const currentItems = command.recalculate ? undefined : hold?.items ?? order.inventoryOverride;
      const items = command.items ?? currentItems ?? demand(order, ops);
      const updated = buildReservation(next, ops, planned, command.schedule, items, now);
      if (hold) Object.assign(hold, updated);
      else if (order.status === 'Confirmed') ops.reservations.push(updated);
      planned.inventoryOverride = command.recalculate ? undefined : command.items ?? order.inventoryOverride;
      Object.assign(order, planned);
      return 'Saved event schedule and equipment quantities';
    }
    case 'confirm': {
      const order = editable(booking);
      requireCondition(!hold && order.schedule, 'Save the delivery and collection schedule before confirming.', 409);
      requireCondition(order.date >= today(new Date(now)), 'The event date has already passed.', 409);
      const items = order.inventoryOverride ?? demand(order, ops);
      ops.reservations.push(buildReservation(next, ops, order, order.schedule, items, now));
      order.status = 'Confirmed';
      return 'Confirmed booking and reserved stock';
    }
    case 'cancel': {
      const order = editable(booking);
      requireCondition(!hold || hold.phase === 'reserved' || hold.phase === 'packed', 'Return dispatched equipment before closing this booking.', 409);
      if (hold) hold.phase = 'released';
      order.status = 'Cancelled';
      return 'Cancelled booking and released stock';
    }
    case 'complete':
      requireCondition(editable(booking).status === 'Confirmed' && hold?.phase === 'returned', 'Inspect the returned equipment before completing the booking.', 409);
      booking!.status = 'Completed';
      return 'Completed booking';
    case 'fulfil': {
      if (command.phase === 'packed' && booking?.stockTracked) {
        requireCondition(booking.schedule, 'Save the delivery and collection schedule before packing.', 409);
      }
      const previousPhase = { packed: 'reserved', delivered: 'packed', collected: 'delivered' } as const;
      requireCondition(hold && hold.phase === previousPhase[command.phase], 'Complete the preceding fulfillment step first.', 409);
      if (command.phase === 'collected') {
        requireCondition(booking?.visit?.['party-end'], 'Record the event end before collecting the equipment.', 409);
        if (command.collectedSkus) {
          const items = hold.items.filter(row => getStock(ops, row.sku).kind === 'equipment');
          const checked = new Set(command.collectedSkus);
          requireCondition(checked.size === items.length && items.every(row => checked.has(row.sku)), 'Check off every equipment item before marking collection.', 409);
        }
      }
      if (command.phase === 'packed') {
        const packed = new Set(command.packedSkus);
        requireCondition(packed.size === hold.items.length && hold.items.every(row => packed.has(row.sku)),
          'Check off every reserved item before marking this booking packed.', 409);
      }
      if (command.phase === 'delivered') {
        for (const row of hold.items) {
          const stock = getStock(ops, row.sku);
          requireCondition(availableStock(ops, stock, now, Math.max(now + 1, hold.until), now, hold.bookingId) >= row.quantity, `Stock is unavailable for dispatch: ${stock.name}.`, 409);
          if (stock.kind === 'consumable') {
            stock.quantity -= row.quantity;
            ops.movements.push({ sku: row.sku, quantity: -row.quantity, reason: 'Issued for delivery', actor, at, bookingId });
          }
        }
        hold.from = Math.min(hold.from, now);
      }
      if (booking && command.phase !== 'packed') {
        const step = command.phase === 'delivered' ? 'arrival' : 'collection';
        (booking.visit ??= {})[step] = { id: command.id, at, actor };
      }
      hold.phase = command.phase;
      return `Marked booking ${command.phase}`;
    }
    case 'onsite': {
      requireCondition(booking?.status === 'Confirmed' && hold?.phase === 'delivered', 'Record arrival before logging party progress.', 409);
      const visit = booking.visit ??= {};
      const next = onsiteSteps.find(step => !visit[step]);
      requireCondition(next === command.step, 'Complete the preceding party step first.', 409);
      if (command.step === 'party-start' || command.step === 'party-end') {
        requireCondition(command.photoHash, 'Attach at least one photo to record the event start or end.');
      }
      const note = command.remark?.trim();
      requireCondition(!note || note.length <= 1500, 'Keep the photo remark within 1,500 characters.');
      requireCondition(!command.remarkSku || hold.items.some(row => row.sku === command.remarkSku), 'Choose an item from this booking.');
      const remark = [command.remarkSku ? getStock(ops, command.remarkSku).name : '', note].filter(Boolean).join(' · ');
      visit[command.step] = { id: command.id, at, actor, ...(remark ? { remark } : {}), photo: Boolean(command.photoHash), ...(command.photoCount ? { photoCount: command.photoCount } : {}) };
      return `Recorded ${onsiteLabels[command.step].toLowerCase()}`;
    }
    case 'remark': {
      requireCondition(booking, 'Booking was not found.', 404);
      requireCondition(command.text.length <= 1500 && (command.text.trim() || command.photoHash), 'Enter a note or attach a photo.');
      (booking.remarks ??= []).push({ id: command.id, at, actor, text: command.text.trim(), photo: Boolean(command.photoHash), ...(command.photoCount ? { photoCount: command.photoCount } : {}) });
      return 'Added staff remark';
    }
    case 'return':
      requireCondition(hold?.phase === 'collected', 'Record collection before inspecting the return.', 409);
      inspect(hold, ops, command.items);
      hold.phase = 'returned';
      hold.inspection = command.items;
      hold.until = now + hold.turnaround * 60000;
      for (const row of command.items) {
        for (const kind of ['missing', 'damaged'] as const) {
          if (row[kind]) ops.exceptions.push({ id: `${command.id}:${row.sku}:${kind}`, sku: row.sku, kind, quantity: row[kind], bookingId: hold.bookingId });
        }
      }
      return 'Recorded inspected return';
  }
}
