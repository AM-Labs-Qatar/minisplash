import { importWorkbook } from './workbook';
import type { ClubState } from '../infrastructure/store/types';
import { applyBillingCommand, liveInvoice, type BillingCommand } from './billing-commands';
import { applyCatalogCommand, type CatalogCommand } from './catalog-commands';
import { applyFulfillmentCommand, type FulfillmentCommand } from './fulfillment-commands';
import { requireCondition } from './guard';
import { applyInventoryCommand, type InventoryCommand } from './inventory-commands';
import { today } from '../domain/booking';
import { emptyOperations, invoiceBalance } from './model';

export type Operation = { id: string } & (
  | { type: 'import-workbook' }
  | { type: 'assign-crew'; bookingId: string; supervisors: string[]; setup: string[] }
  | { type: 'insurance-refund'; bookingId: string; status: 'refunded' | 'not-refunded' }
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
    case 'assign-crew': {
      requireCondition(booking && !['Cancelled', 'Completed'].includes(booking.status), 'Only active bookings can be assigned.', 409);
      for (const [ids, role] of [[command.supervisors, 'event-supervisor'], [command.setup, 'setup-team']] as const) {
        requireCondition(ids.length <= 50 && new Set(ids).size === ids.length, 'Select each team member once.');
        requireCondition(ids.every(id => next.staffUsers?.some(user => user.id === id && user.role === role && user.enabled)), 'Choose active staff with the matching role.');
      }
      booking!.crew = { supervisors: [...command.supervisors], setup: [...command.setup] };
      const names = [...command.supervisors, ...command.setup].map(id => next.staffUsers?.find(user => user.id === id)?.name).join(', ');
      activity = names ? `Assigned booking team: ${names}` : 'Cleared booking team assignments';
      break;
    }
    case 'import-workbook':
      if (!importWorkbook(next, actor, at)) return state;
      activity = 'Imported stock and usage from the inventory workbook';
      break;
    case 'condition':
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
    case 'onsite':
    case 'remark':
      if (command.type === 'confirm' && ops.workbookUsage) {
        requireCondition(activeInvoice && invoice && invoiceBalance(invoice, today(new Date(now))).balance === 0,
          'Record the full invoice payment before confirming this booking.', 409);
      }
      activity = applyFulfillmentCommand(next, ops, command, booking, hold, actor, at, now, bookingId);
      break;
    case 'insurance-refund':
      requireCondition(booking, 'Booking was not found.', 404);
      requireCondition(hold?.phase === 'returned' || booking.status === 'Completed', 'Save the equipment inspection before recording the insurance refund status.', 409);
      if (booking.insuranceRefund?.status === command.status) return state;
      booking.insuranceRefund = { status: command.status, at, actor };
      activity = command.status === 'refunded' ? 'Marked insurance as refunded' : 'Marked insurance as not refunded';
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
