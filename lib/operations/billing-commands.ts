import { today } from '../domain/booking';
import type { ClubBooking } from '../infrastructure/store/types';
import { appendEntry, issueInvoice } from './billing';
import { requireCondition } from './guard';
import { invoiceBalance, type Invoice, type InvoiceEntry, type Operations } from './model';

export type BillingCommand =
  | { type: 'invoice'; bookingId: string; due: string }
  | { type: 'entry'; bookingId: string; entry: Pick<InvoiceEntry, 'type' | 'amount' | 'method' | 'reference' | 'paymentId'> };

export function applyBillingCommand(
  ops: Operations,
  command: BillingCommand & { id: string },
  booking: ClubBooking | undefined,
  invoice: Invoice | undefined,
  activeInvoice: boolean | Invoice | undefined,
  actor: string,
  at: string,
  now: number,
): string {
  switch (command.type) {
    case 'invoice': {
      requireCondition(booking && !activeInvoice, 'This booking already has an invoice.', 409);
      const issued = issueInvoice(ops, booking, command.due, now);
      return `Issued invoice ${issued.number}`;
    }
    case 'entry':
      requireCondition(invoice, 'Issue an invoice before recording payments.');
      if (ops.workbookUsage && command.entry.type === 'payment') {
        requireCondition(command.entry.amount === invoiceBalance(invoice, today(new Date(now))).balance, 'Record the full outstanding balance in one payment.', 409);
      }
      appendEntry(ops, invoice, { ...command.entry, actor, at, id: command.id }, today(new Date(now)));
      return `Recorded ${command.entry.type} on ${invoice.number}`;
  }
}

export function liveInvoice(ops: Operations, bookingId: string | undefined, now: number) {
  const invoice = ops.invoices.filter(row => row.bookingId === bookingId).at(-1);
  const active = invoice && !invoiceBalance(invoice, today(new Date(now))).voided;
  return { invoice, activeInvoice: active };
}
