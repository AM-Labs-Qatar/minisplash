import { parseIsoDate, today } from '../domain/booking';
import type { ClubBooking } from '../infrastructure/store/types';
import { invoiceBalance, type Invoice, type InvoiceEntry, type Operations } from './model';
import { requireCondition } from './guard';

export function issueInvoice(ops: Operations, booking: ClubBooking, due: string, now: number): Invoice {
  requireCondition(booking.status !== 'Cancelled', 'Cancelled bookings cannot be invoiced.');
  const issued = today(new Date(now));
  requireCondition(parseIsoDate(due) && due >= issued, 'Enter a due date on or after the issue date.');
  requireCondition(Number.isFinite(booking.quote) && booking.quote! >= 0, 'This booking has no stored price.');
  const lines = structuredClone(booking.lines?.length ? booking.lines : [{ name: booking.packageName ?? 'Booking', amount: booking.quote! }]);
  const lineTotal = lines.reduce((sum, line) => sum + Math.round((line.amount ?? 0) * 100), 0);
  const total = Math.round(booking.quote! * 100);
  requireCondition(lineTotal === total, 'The stored charges do not match the stored total. Review the booking before invoicing.', 409);
  const invoice: Invoice = {
    number: `MSI-${String(ops.nextInvoice++).padStart(6, '0')}`,
    bookingId: booking.id, currency: 'QAR', issued, due,
    customer: { name: booking.name ?? '', email: booking.email ?? '', tel: booking.tel ?? '', address: booking.location ?? '' },
    date: booking.date, time: booking.eventTime ?? '', packageName: booking.packageName ?? booking.packageId,
    selections: [...booking.chosen ?? []], lines, total, entries: [],
  };
  ops.invoices.push(invoice);
  return invoice;
}

export function appendEntry(ops: Operations, invoice: Invoice, entry: InvoiceEntry, date: string) {
  const ledger = invoiceBalance(invoice, date);
  requireCondition(!ledger.voided, 'This invoice is void.', 409);
  requireCondition(entry.reference.trim().length > 0 && entry.reference.length <= 160, 'Enter a payment reference or a reason.');
  if (entry.type === 'void') {
    requireCondition(ledger.paid === 0, 'Refund recorded payments before voiding this invoice.', 409);
  } else {
    requireCondition(Number.isSafeInteger(entry.amount) && entry.amount > 0, 'Enter a positive QAR amount.');
    if (entry.type === 'payment') {
      requireCondition(['Cash', 'Bank transfer', 'Card terminal', 'Card online', 'Other'].includes(entry.method ?? ''), 'Choose a payment method.');
      requireCondition(entry.amount <= ledger.balance, 'Payment exceeds the outstanding balance.', 409);
      requireCondition(!ops.invoices.some(record => record.entries.some(row => row.type === 'payment' && row.method === entry.method && row.reference.toLowerCase() === entry.reference.toLowerCase())), 'That payment reference has already been recorded.', 409);
    } else if (entry.type === 'credit') {
      requireCondition(entry.amount <= invoice.total - ledger.credited, 'Credit exceeds the uncredited invoice total.', 409);
    } else {
      requireCondition(!invoice.entries.some(row => row.type === 'refund' && row.reference.toLowerCase() === entry.reference.toLowerCase()), 'That refund reference has already been recorded.', 409);
      const paid = invoice.entries.find(row => row.id === entry.paymentId && row.type === 'payment');
      const refunded = invoice.entries.reduce((sum, row) => sum + (row.type === 'refund' && row.paymentId === entry.paymentId ? row.amount : 0), 0);
      requireCondition(paid && entry.amount <= paid.amount - refunded, 'Select a payment with enough unrefunded funds.', 409);
    }
  }
  invoice.entries.push(entry);
}
