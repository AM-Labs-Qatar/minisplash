import { createHash } from 'node:crypto';
import type { BookedClub, BookingReceipt, ClubStore } from '../infrastructure/store/types';
import { invoiceBalance, type Invoice } from '../operations/model';
import { filsFromQuoteQar } from './sadad/sadad';
import { captureAmount, paymentGateway, type GatewayPaymentEvent, type PaymentForm } from './index';

const CARD_ONLINE = 'Card online';

export type SettledCheckout = {
  receipt: BookingReceipt;
  /** Present when the customer must finish on a hosted page that has a URL. */
  payUrl?: string;
  /** Present when the customer browser must POST the Sadad form. */
  payForm?: PaymentForm;
};

export type CheckoutContact = {
  mobile: string;
  language: string;
};

/** Sadad checkout stores an attempt and returns the browser form. Demo settlement lives on the store. */
export async function settleCheckoutPayment(
  store: ClubStore,
  booked: BookedClub,
  urls: { successUrl: string; cancelUrl: string },
  contact: CheckoutContact = { mobile: '', language: 'en' },
): Promise<SettledCheckout> {
  const booking = booked.state.bookings.find((row) => row.id === booked.receipt.id);
  if (!booking) {
    return { receipt: { ...booked.receipt, payment: 'Pending' } };
  }

  const existing = booked.state.operations?.invoices.filter((row) => row.bookingId === booking.id).at(-1);
  if (existing && existing.entries.some((row) => row.type === 'payment' && row.method === CARD_ONLINE)) {
    return { receipt: receiptFromInvoice(booked.receipt, existing) };
  }

  const gateway = paymentGateway();
  if (gateway.provider === 'sadad') {
    const amount = captureAmount(filsFromQuoteQar(booking.quote ?? 0));
    await store.ensurePaymentAttempt({
      bookingId: booking.id,
      provider: 'sadad',
      amountFils: amount,
      now: Date.now(),
    });
    const session = await gateway.createCheckout({
      amount,
      currency: 'QAR',
      bookingId: booking.id,
      invoiceNumber: existing?.number ?? '',
      customerEmail: booking.email ?? '',
      description: booking.packageName ?? booking.id,
      successUrl: urls.successUrl,
      cancelUrl: urls.cancelUrl,
      mobile: contact.mobile,
      language: contact.language,
    });
    return {
      receipt: { ...booked.receipt, payment: 'Pending' },
      ...(session.form ? { payForm: session.form } : {}),
    };
  }

  return { receipt: { ...booked.receipt, payment: booked.receipt.payment } };
}

export async function applyGatewayEvent(store: ClubStore, event: GatewayPaymentEvent): Promise<{ ok: true } | { ok: false; message: string }> {
  // Terminal failure: acknowledge so the provider does not retry forever.
  if (event.kind === 'failed') return { ok: true };
  const snapshot = await store.load();
  const invoice = snapshot.state.operations?.invoices.find((row) => row.number === event.invoiceNumber && row.bookingId === event.bookingId);
  if (!invoice) return { ok: false, message: 'Invoice was not found for this payment.' };

  if (event.kind === 'paid') {
    const already = invoice.entries.some(
      (row) => row.type === 'payment' && row.method === CARD_ONLINE && row.reference === (event.paymentReference ?? event.sessionId),
    );
    if (already) return { ok: true };
    const balance = invoiceBalance(invoice, invoice.issued).balance;
    const amount = Math.min(event.amount, balance);
    if (amount <= 0) return { ok: true };
    await store.operate(
      {
        id: uuidFromGatewayId(event.id),
        type: 'entry',
        bookingId: event.bookingId,
        entry: {
          type: 'payment',
          amount,
          method: CARD_ONLINE,
          reference: event.paymentReference ?? event.sessionId,
        },
      },
      'gateway',
    );
    return { ok: true };
  }

  // refunded
  const payment = invoice.entries.find(
    (row) => row.type === 'payment' && row.method === CARD_ONLINE && row.reference === event.paymentReference,
  );
  if (!payment) return { ok: false, message: 'Original card payment was not found.' };
  const already = invoice.entries.some((row) => row.type === 'refund' && row.reference === event.id);
  if (already) return { ok: true };
  await store.operate(
    {
      id: uuidFromGatewayId(`refund:${event.id}`),
      type: 'entry',
      bookingId: event.bookingId,
      entry: {
        type: 'refund',
        amount: event.amount,
        reference: event.id,
        paymentId: payment.id,
      },
    },
    'gateway',
  );
  return { ok: true };
}

/** Staff refund of a Card online payment — call gateway first, then ledger. */
export async function refundCardPayment(
  store: ClubStore,
  input: { bookingId: string; paymentId: string; amount: number; reason: string },
): Promise<{ ok: true } | { ok: false; message: string }> {
  const snapshot = await store.load();
  const invoice = snapshot.state.operations?.invoices.filter((row) => row.bookingId === input.bookingId).at(-1);
  if (!invoice) return { ok: false, message: 'Issue an invoice before recording refunds.' };
  const payment = invoice.entries.find((row) => row.id === input.paymentId && row.type === 'payment');
  if (!payment) return { ok: false, message: 'Select a payment with enough unrefunded funds.' };
  if (payment.method !== CARD_ONLINE) {
    return { ok: false, message: 'Use the ledger form for offline refunds.' };
  }
  const refunded = invoice.entries
    .filter((row) => row.type === 'refund' && row.paymentId === payment.id)
    .reduce((sum, row) => sum + row.amount, 0);
  const remaining = payment.amount - refunded;
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0 || input.amount > remaining) {
    return { ok: false, message: 'Select a payment with enough unrefunded funds.' };
  }
  const gateway = paymentGateway();
  const event = await gateway.refund({
    paymentReference: payment.reference,
    amount: input.amount,
    reason: input.reason,
    bookingId: input.bookingId,
    invoiceNumber: invoice.number,
  });
  return applyGatewayEvent(store, event);
}

function receiptFromInvoice(base: BookingReceipt, invoice: Invoice): BookingReceipt {
  const balance = invoiceBalance(invoice, invoice.issued);
  return {
    ...base,
    payment: balance.status === 'Settled' ? CARD_ONLINE : balance.status,
  };
}

function uuidFromGatewayId(value: string): string {
  const hex = createHash('sha256').update(value).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(12, 15)}-8${hex.slice(15, 18)}-${hex.slice(18, 30)}`;
}
