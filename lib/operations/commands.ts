import type { ClubState } from '../infrastructure/store/types';
import { applyBillingCommand, liveInvoice, type BillingCommand } from './billing-commands';
import { applyCatalogCommand, type CatalogCommand } from './catalog-commands';
import { applyFulfillmentCommand, type FulfillmentCommand } from './fulfillment-commands';
import { requireCondition } from './guard';
import { applyInventoryCommand, type InventoryCommand } from './inventory-commands';
import { emptyOperations } from './model';

export type Operation = { id: string } & (
  | InventoryCommand
  | CatalogCommand
  | FulfillmentCommand
  | BillingCommand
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
  const { invoice, activeInvoice } = liveInvoice(ops, bookingId, now);

  let activity = '';
  switch (command.type) {
    case 'stock':
    case 'stock-details':
    case 'count':
    case 'movement':
    case 'resolve': {
      const note = applyInventoryCommand(next, ops, command, actor, at, now, bookingId);
      if (!note && command.type === 'count') return state;
      activity = note;
      break;
    }
    case 'recipe':
      activity = applyCatalogCommand(ops, command);
      break;
    case 'buffers':
    case 'schedule':
    case 'confirm':
    case 'cancel':
    case 'complete':
    case 'fulfil':
    case 'return':
      activity = applyFulfillmentCommand(next, ops, command, booking, hold, actor, at, now, bookingId);
      break;
    case 'invoice':
    case 'entry':
      activity = applyBillingCommand(ops, command, booking, invoice, activeInvoice, actor, at, now);
      break;
  }

  if (activity) ops.activity.push({ id: command.id, at, actor, text: activity, bookingId });
  ops.commands[command.id] = fingerprint;
  return next;
}
