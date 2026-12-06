import { amendBooking, type BookingAmendment } from './booking-amendments';
import { appendEntry } from './billing';
import { importWorkbook } from './workbook';
import type { ClubState } from '../infrastructure/store/types';
import { applyBillingCommand, liveInvoice, type BillingCommand } from './billing-commands';
import { applyCatalogCommand, type CatalogCommand } from './catalog-commands';
import { applyFulfillmentCommand, type FulfillmentCommand } from './fulfillment-commands';
import { requireCondition } from './guard';
import { applyInventoryCommand, type InventoryCommand } from './inventory-commands';
import { isInsuranceLine, today } from '../domain/booking';
import { emptyOperations, invoiceBalance } from './model';

export type Operation = { id: string } & (
  | { type: 'import-workbook' }
  | { type: 'assign-crew'; bookingId: string; supervisors: string[]; setup: string[] }
  | BookingAmendment
  | { type: 'insurance-refund'; bookingId: string; status?: 'refunded' | 'not-refunded'; amount?: number }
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
    case 'amend-booking':
      requireCondition(booking, 'Booking was not found.', 404);
      activity = amendBooking(next, ops, booking, hold, invoice, command, now);
      break;
    case 'insurance-refund': {
      requireCondition(booking, 'Booking was not found.', 404);
      requireCondition(hold?.phase === 'returned' || booking.status === 'Completed', 'Save the equipment inspection before recording the insurance refund.', 409);
      if (command.amount === undefined) {
        requireCondition(command.status && booking.insuranceRefund?.amount === undefined, 'Enter an insurance refund amount.');
        if (booking.insuranceRefund?.status === command.status) return state;
        booking.insuranceRefund = { status: command.status, at, actor };
        activity = command.status === 'refunded' ? 'Marked insurance as refunded' : 'Marked insurance as not refunded';
        break;
      }
      const amount = command.amount;
      const maximum = (invoice?.lines ?? booking.lines ?? []).filter(isInsuranceLine)
        .reduce((sum, line) => sum + Math.round((line.amount ?? 0) * 100), 0);
      requireCondition(Number.isSafeInteger(amount) && amount >= 0 && amount <= maximum,
        'Enter an amount between zero and the original insurance charge.');
      const previous = booking.insuranceRefund;
      if (previous?.amount === amount && previous.status !== 'approved') return state;
      requireCondition(previous?.status !== 'refunded' &&
        (previous?.amount === undefined || (previous.status === 'approved' && previous.amount === amount)),
        'An insurance decision is already recorded.', 409);
      if (amount > 0) {
        requireCondition(activeInvoice && invoice, 'Issue an active invoice before recording an insurance refund.');
        const date = today(new Date(now));
        const account = invoiceBalance(invoice, date);
        const alreadyApproved = previous?.status === 'approved';
        requireCondition(account.balance === 0 && (alreadyApproved || account.refundDue === 0),
          'Settle the invoice balance before recording the insurance refund.', 409);
        if (!alreadyApproved) {
          appendEntry(ops, invoice, { id: command.id + '-credit', type: 'credit', amount, reference: 'Insurance refund', actor, at }, date);
        }
        let remaining = alreadyApproved ? Math.min(amount, account.refundDue) : amount;
        for (const payment of invoice.entries.filter(entry => entry.type === 'payment')) {
          if (!remaining) break;
          const refunded = invoice.entries.filter(entry => entry.type === 'refund' && entry.paymentId === payment.id)
            .reduce((sum, entry) => sum + entry.amount, 0);
          const portion = Math.min(remaining, payment.amount - refunded);
          if (portion <= 0) continue;
          appendEntry(ops, invoice, {
            id: command.id + '-' + payment.id, type: 'refund', amount: portion, paymentId: payment.id,
            reference: 'Insurance refund · ' + payment.id, actor, at,
          }, date);
          remaining -= portion;
        }
        requireCondition(remaining === 0, 'The invoice does not have enough recorded payments for this refund.', 409);
      }
      booking.insuranceRefund = { status: amount ? 'refunded' : 'not-refunded', amount, at, actor };
      activity = amount ? 'Recorded insurance refund' : 'Recorded no insurance refund';
      break;
    }
    case 'invoice':
    case 'entry':
      activity = applyBillingCommand(ops, command, booking, invoice, activeInvoice, actor, at, now);
      break;
  }

  if (activity) ops.activity.push({ id: command.id, at, actor, text: activity, bookingId });
  ops.commands[command.id] = fingerprint;
  return next;
}
