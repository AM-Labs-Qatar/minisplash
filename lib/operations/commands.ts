import { parseIsoDate, today } from '../domain/booking';
import type { ClubBooking, ClubState } from '../infrastructure/store/types';
import { appendEntry, issueInvoice } from './billing';
import { emptyOperations, invoiceBalance, type Inspection, type InvoiceEntry, type Quantity, type Schedule, type StockItem } from './model';
import { availableStock, buildReservation, demand, getStock, inspect, isQuantity, requireCondition } from './stock';

export type Operation = { id: string } & (
  | { type: 'stock'; item: Omit<StockItem, 'quantity'> }
  | { type: 'stock-details'; item: Omit<StockItem, 'quantity'>; originalSku?: string; openingCount?: number }
  | { type: 'count'; sku: string; quantity: number; expected: number }
  | { type: 'movement'; sku: string; quantity: number; reason: string; bookingId?: string }
  | { type: 'recipe'; source: string; items: Quantity[] }
  | { type: 'buffers'; setup: number; turnaround: number }
  | { type: 'resolve'; exceptionId: string; reason: string; retire: boolean }
  | { type: 'schedule'; bookingId: string; schedule: Schedule; items?: Quantity[]; recalculate?: boolean }
  | { type: 'confirm'; bookingId: string }
  | { type: 'cancel' | 'complete'; bookingId: string }
  | { type: 'fulfil'; bookingId: string; phase: 'packed' | 'delivered' | 'collected' }
  | { type: 'return'; bookingId: string; items: Inspection[] }
  | { type: 'invoice'; bookingId: string; due: string }
  | { type: 'entry'; bookingId: string; entry: Pick<InvoiceEntry, 'type' | 'amount' | 'method' | 'reference' | 'paymentId'> }
);

export function applyOperation(state: ClubState, command: Operation, actor: string, now: number): ClubState {
  requireCondition(/^[a-f0-9-]{36}$/.test(command.id), 'Invalid operation reference.');
  const fingerprint = JSON.stringify(command);
  const previous = state.operations?.commands[command.id];
  if (previous) {
    requireCondition(previous === fingerprint, 'This operation reference was already used.', 409);
    return state;
  }
  const next = structuredClone(state);
  const ops = next.operations ??= emptyOperations();
  const at = new Date(now).toISOString();
  const bookingId = 'bookingId' in command ? command.bookingId : undefined;
  const booking = bookingId ? next.bookings.find(row => row.id === bookingId) : undefined;
  requireCondition(!bookingId || booking, 'Booking was not found.', 404);
  const hold = ops.reservations.find(row => row.bookingId === bookingId && row.phase !== 'released');
  const invoice = ops.invoices.filter(row => row.bookingId === bookingId).at(-1);
  const activeInvoice = invoice && !invoiceBalance(invoice, today(new Date(now))).voided;
  let activity = '';

  switch (command.type) {
    case 'stock-details':
    case 'stock': {
      const item = command.item;
      requireCondition(/^[A-Z0-9][A-Z0-9_-]{0,31}$/.test(item.sku) && item.name.trim().length > 0 && item.name.length <= 100 && ['equipment', 'consumable'].includes(item.kind) && isQuantity(item.low), 'Enter a valid SKU, stock name, type and threshold.');
      const existing = ops.stock.find(row => row.sku === item.sku);
      if (command.type === 'stock-details') {
        if (!command.originalSku) {
          requireCondition(!existing, 'That SKU is already in use.', 409);
          const quantity = command.openingCount ?? 0;
          requireCondition(isQuantity(quantity), 'Enter a valid starting quantity.');
          ops.stock.push({ ...item, quantity });
          if (quantity) ops.movements.push({ sku: item.sku, quantity, reason: 'Starting stock', actor, at });
          activity = `Added stock item ${item.sku}`;
          break;
        }
        const stock = getStock(ops, command.originalSku);
        requireCondition(!existing || existing === stock, 'That SKU is already in use.', 409);
        const oldSku = stock.sku;
        const linkedRows = [
          ...Object.values(ops.recipes).flat(),
          ...next.bookings.flatMap(order => order.inventoryOverride ?? []),
        ];
        const fulfillmentRows = [
          ...ops.reservations.flatMap(reservation => [...reservation.items, ...reservation.inspection ?? []]),
          ...ops.exceptions,
        ];
        requireCondition(stock.kind === item.kind || !fulfillmentRows.some(row => row.sku === oldSku), 'Stock type cannot change after this item has been reserved or inspected.', 409);
        if (oldSku !== item.sku) {
          for (const row of [...linkedRows, ...fulfillmentRows, ...ops.movements]) {
            if (row.sku === oldSku) row.sku = item.sku;
          }
        }
        Object.assign(stock, item);
        activity = oldSku === item.sku ? `Edited stock item ${item.sku}` : `Changed SKU from ${oldSku} to ${item.sku}`;
        break;
      }
      requireCondition(!existing || existing.kind === item.kind, 'An existing SKU cannot change stock type.');
      if (existing) Object.assign(existing, item);
      else ops.stock.push({ ...item, quantity: 0 });
      activity = `Saved stock item ${item.sku}`;
      break;
    }
    case 'count':
    case 'movement': {
      const stock = getStock(ops, command.sku);
      let quantity = command.quantity;
      let reason = 'Stock count updated';
      if (command.type === 'count') {
        requireCondition(isQuantity(quantity), 'Enter a whole stock count between 0 and 1,000,000.');
        requireCondition(quantity === stock.quantity || stock.quantity === command.expected, 'The stock count changed. Reload and try again.', 409);
        quantity -= stock.quantity;
        if (!quantity) return state;
      } else {
        reason = command.reason;
        requireCondition(isQuantity(Math.abs(quantity)) && quantity !== 0 && reason.trim().length > 0 && reason.length <= 160, 'Enter a nonzero quantity and a reason.');
      }
      requireCondition(isQuantity(stock.quantity + quantity), 'Stock quantity would be invalid.');
      requireCondition(quantity > 0 || availableStock(ops, stock, now, Infinity, now) + quantity >= 0, 'Adjustment would remove reserved or quarantined stock.', 409);
      stock.quantity += quantity;
      ops.movements.push({ sku: stock.sku, quantity, reason, actor, at, bookingId });
      activity = `Adjusted ${stock.sku} by ${quantity}: ${reason}`;
      break;
    }
    case 'recipe':
      requireCondition(/^(item|package):.{1,120}$/.test(command.source), 'Choose a package or item to map.');
      validateRows(command.items);
      command.items.forEach(row => getStock(ops, row.sku));
      ops.recipes[command.source] = command.items;
      activity = `Updated stock mapping for ${command.source}`;
      break;
    case 'buffers':
      requireCondition([command.setup, command.turnaround].every(value => isQuantity(value) && value <= 1440), 'Enter buffers between 0 and 1,440 minutes.');
      ops.setup = command.setup;
      ops.turnaround = command.turnaround;
      activity = 'Updated setup and turnaround buffers for future reservations';
      break;
    case 'resolve': {
      const issue = ops.exceptions.find(row => row.id === command.exceptionId);
      requireCondition(issue && !issue.resolved && command.reason.trim() && command.reason.length <= 160, 'Choose an open issue and enter a resolution.');
      issue.resolved = at;
      if (command.retire) {
        getStock(ops, issue.sku).quantity -= issue.quantity;
        ops.movements.push({ sku: issue.sku, quantity: -issue.quantity, reason: command.reason, actor, at, bookingId: issue.bookingId });
      }
      ops.activity.push({ id: command.id, at, actor, text: `Resolved ${issue.kind} ${issue.sku}: ${command.reason}`, bookingId: issue.bookingId });
      break;
    }
    case 'schedule': {
      const order = editable(booking);
      requireCondition(!hold || hold.phase === 'reserved', 'Unpack or complete fulfillment before changing this reservation.', 409);
      const date = command.schedule.eventTime.slice(0, 10);
      requireCondition(parseIsoDate(date) && date >= today(new Date(now)), 'Choose a current or future event date.');
      const planned = { ...order, date, eventTime: command.schedule.eventTime.slice(11), schedule: command.schedule };
      validateRows(command.items ?? []);
      const currentItems = command.recalculate ? undefined : hold?.items ?? order.inventoryOverride;
      const items = command.items ?? currentItems ?? demand(order, ops);
      const updated = buildReservation(next, ops, planned, command.schedule, items, now);
      if (hold) Object.assign(hold, updated);
      else if (order.status === 'Confirmed') ops.reservations.push(updated);
      planned.inventoryOverride = command.recalculate ? undefined : command.items ?? order.inventoryOverride;
      Object.assign(order, planned);
      activity = 'Saved event schedule and equipment quantities';
      break;
    }
    case 'confirm': {
      const order = editable(booking);
      requireCondition(!hold && order.schedule, 'Save the delivery and collection schedule before confirming.', 409);
      requireCondition(order.date >= today(new Date(now)), 'The event date has already passed.', 409);
      const items = order.inventoryOverride ?? demand(order, ops);
      ops.reservations.push(buildReservation(next, ops, order, order.schedule, items, now));
      order.status = 'Confirmed';
      activity = 'Confirmed booking and reserved stock';
      break;
    }
    case 'cancel': {
      const order = editable(booking);
      requireCondition(!hold || hold.phase === 'reserved' || hold.phase === 'packed', 'Return dispatched equipment before closing this booking.', 409);
      if (hold) hold.phase = 'released';
      order.status = 'Cancelled';
      activity = 'Cancelled booking and released stock';
      break;
    }
    case 'complete':
      requireCondition(editable(booking).status === 'Confirmed' && hold?.phase === 'returned', 'Inspect the returned equipment before completing the booking.', 409);
      booking!.status = 'Completed';
      activity = 'Completed booking';
      break;
    case 'fulfil': {
      const previousPhase = { packed: 'reserved', delivered: 'packed', collected: 'delivered' } as const;
      requireCondition(hold && hold.phase === previousPhase[command.phase], 'Complete the preceding fulfillment step first.', 409);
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
      hold.phase = command.phase;
      activity = `Marked booking ${command.phase}`;
      break;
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
      activity = 'Recorded inspected return';
      break;
    case 'invoice': {
      requireCondition(booking && !activeInvoice, 'This booking already has an invoice.', 409);
      const issued = issueInvoice(ops, booking, command.due, now);
      activity = `Issued invoice ${issued.number}`;
      break;
    }
    case 'entry':
      requireCondition(invoice, 'Issue an invoice before recording payments.');
      appendEntry(ops, invoice, { ...command.entry, actor, at, id: command.id }, today(new Date(now)));
      activity = `Recorded ${command.entry.type} on ${invoice.number}`;
      break;
  }
  if (activity) ops.activity.push({ id: command.id, at, actor, text: activity, bookingId });
  ops.commands[command.id] = fingerprint;
  return next;
}

function editable(booking: ClubBooking | undefined): ClubBooking {
  requireCondition(booking && ['Requested', 'Confirmed'].includes(booking.status), 'This booking cannot be changed.', 409);
  return booking;
}

function validateRows(items: Quantity[]) {
  requireCondition(items.length <= 150 && new Set(items.map(row => row.sku)).size === items.length && items.every(row => isQuantity(row.quantity) && row.quantity > 0), 'Enter one positive quantity per SKU.');
}
