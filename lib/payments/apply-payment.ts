import { createHash } from 'node:crypto';
import { bookingDaySchedule } from '../operations/customer-stock';
import { buildReservation } from '../operations/fulfillment';
import { appendEntry, issueInvoice } from '../operations/billing';
import { emptyOperations, invoiceBalance, type Invoice } from '../operations/model';
import { demand } from '../operations/stock';
import type { BookingReceipt, ClubBooking, ClubState, PaymentAttemptRecord, PaymentAttemptStatus, PaymentSettlementInput } from '../infrastructure/store/types';
import { filsFromQuoteQar } from './sadad/sadad';
import { captureAmount } from './gateway';

const CARD_ONLINE = 'Card online';
const AMOUNT_FLAG = 'Payment amount does not match this booking. Review it before recording a sale.';
const CANCELLED_FLAG = 'Payment received on a cancelled booking. Refund in the Sadad portal, then mark refunded.';

export type PaymentFact = {
  bookingId: string;
  eventKey: string;
  channel: 'callback' | 'webhook' | 'demo';
  amountFils: number | null;
  outcome: 'paid' | 'failed';
  attempt: PaymentAttemptStatus;
  reference: string;
  now: number;
};

export type PaymentDecision = {
  state: ClubState;
  changed: boolean;
  settled: boolean;
  flagged: 'amount_mismatch' | 'manual_refund' | null;
  customerPayment: string;
  nextStatus: PaymentAttemptStatus;
  recordEvent: boolean;
};

export function captureForQuote(quote: number): number {
  return captureAmount(filsFromQuoteQar(quote));
}

export function payableAmount(amount: number | null): amount is number {
  return typeof amount === 'number' && Number.isSafeInteger(amount) && amount > 0;
}

export function forwardAttemptStatus(current: PaymentAttemptStatus, incoming: PaymentAttemptStatus): PaymentAttemptStatus {
  if (current === 'paid') return 'paid';
  const rank: Record<PaymentAttemptStatus, number> = { started: 0, processing: 1, failed: 2, paid: 3 };
  return rank[incoming] > rank[current] ? incoming : current;
}

export function factFromSettlement(input: PaymentSettlementInput, bookingId: string, amountFils: number): PaymentFact {
  if (input.channel === 'demo') {
    return {
      bookingId,
      eventKey: `demo:${bookingId}`,
      channel: 'demo',
      amountFils,
      outcome: 'paid',
      attempt: 'paid',
      reference: `demo:${bookingId}`,
      now: input.now,
    };
  }
  return {
    bookingId: input.bookingId,
    eventKey: input.eventKey,
    channel: input.channel,
    amountFils: input.amountFils,
    outcome: input.outcome,
    attempt: input.attempt,
    reference: input.reference,
    now: input.now,
  };
}

export function applyVerifiedPayment(state: ClubState, fact: PaymentFact, attempt: PaymentAttemptRecord): PaymentDecision {
  const booking = state.bookings.find((row) => row.id === fact.bookingId);
  const payment = booking?.payment ?? 'Pending';
  const hold = {
    state,
    changed: false,
    settled: false,
    flagged: null as PaymentDecision['flagged'],
    customerPayment: payment,
    nextStatus: attempt.status,
    recordEvent: false,
  };
  if (!booking) return hold;
  if (fact.reference.length > 160 || fact.eventKey.length > 200) return hold;
  if (!payableAmount(fact.amountFils)) return hold;

  if (fact.outcome !== 'paid') {
    return {
      ...hold,
      recordEvent: true,
      nextStatus: forwardAttemptStatus(attempt.status, fact.attempt === 'paid' ? 'processing' : fact.attempt),
    };
  }
  if (fact.amountFils !== attempt.amountFils) {
    return flag(state, booking, fact, attempt.status, 'amount_mismatch', AMOUNT_FLAG, payment);
  }
  if (booking.status === 'Cancelled') {
    return flag(state, booking, fact, forwardAttemptStatus(attempt.status, 'paid'), 'manual_refund', CANCELLED_FLAG, 'Payment received');
  }
  if (attempt.status === 'paid' || hasCardPayment(state, booking.id)) {
    return { ...hold, settled: true, recordEvent: true, customerPayment: CARD_ONLINE, nextStatus: 'paid' };
  }

  const next = structuredClone(state);
  const ops = next.operations ??= emptyOperations();
  const live = next.bookings.find((row) => row.id === booking.id)!;
  const invoice = openInvoice(ops, live, fact.now);
  if (!invoice.entries.some((row) => row.type === 'payment' && row.method === CARD_ONLINE)) {
    const balance = invoiceBalance(invoice, invoice.issued).balance;
    const amount = Math.min(fact.amountFils, balance);
    if (amount > 0) {
      appendEntry(ops, invoice, {
        id: entryId(`card:${live.id}`),
        type: 'payment',
        amount,
        method: CARD_ONLINE,
        reference: `card:${live.id}`,
        actor: 'Website',
        at: new Date(fact.now).toISOString(),
      }, invoice.issued);
    }
  }
  if (ops.workbookUsage) reservePaidStock(next, live, fact.now);
  else note(ops, live.id, `${live.id}:card`, 'Card payment received', fact.now);
  return {
    state: next,
    changed: true,
    settled: true,
    flagged: null,
    customerPayment: CARD_ONLINE,
    nextStatus: 'paid',
    recordEvent: true,
  };
}

export function receiptFor(booking: ClubBooking, payment: string): BookingReceipt {
  return {
    id: booking.id,
    packageName: booking.packageName ?? '',
    date: booking.date,
    quote: typeof booking.quote === 'number' ? booking.quote : 0,
    payment,
    ...(booking.stockTracked ? { confirmed: true } : {}),
  };
}

function flag(
  state: ClubState,
  booking: ClubBooking,
  fact: PaymentFact,
  nextStatus: PaymentAttemptStatus,
  flagged: 'amount_mismatch' | 'manual_refund',
  text: string,
  customerPayment: string,
): PaymentDecision {
  const next = structuredClone(state);
  const ops = next.operations ??= emptyOperations();
  const live = next.bookings.find((row) => row.id === booking.id)!;
  const paymentChanged = flagged === 'manual_refund' && live.payment !== 'Payment received';
  if (paymentChanged) live.payment = 'Payment received';
  const changed = note(ops, live.id, `${live.id}:${flagged}`, text, fact.now) || paymentChanged;
  return {
    state: changed ? next : state,
    changed,
    settled: false,
    flagged,
    customerPayment,
    nextStatus,
    recordEvent: true,
  };
}

function note(ops: ReturnType<typeof emptyOperations>, bookingId: string, id: string, text: string, now: number): boolean {
  if (ops.activity.some((row) => row.id === id)) return false;
  ops.activity.push({ id, at: new Date(now).toISOString(), actor: 'Website', text, bookingId });
  return true;
}

function openInvoice(ops: ReturnType<typeof emptyOperations>, booking: ClubBooking, now: number): Invoice {
  const existing = ops.invoices.filter((row) => row.bookingId === booking.id).at(-1);
  if (existing && !invoiceBalance(existing, existing.issued).voided) return existing;
  return issueInvoice(ops, booking, booking.date, now);
}

function hasCardPayment(state: ClubState, bookingId: string): boolean {
  return Boolean(state.operations?.invoices.some((invoice) =>
    invoice.bookingId === bookingId && invoice.entries.some((row) => row.type === 'payment' && row.method === CARD_ONLINE),
  ));
}

function reservePaidStock(state: ClubState, booking: ClubBooking, now: number) {
  const ops = state.operations;
  if (!ops?.workbookUsage || booking.status === 'Cancelled') return;
  const held = ops.reservations.some((row) => row.bookingId === booking.id && row.phase !== 'released');
  if (!held) {
    const hold = buildReservation(
      state,
      ops,
      booking,
      bookingDaySchedule(booking.date, booking.eventTime),
      demand(booking, ops),
      now,
    );
    ops.reservations.push(hold);
  }
  booking.stockTracked = true;
  booking.status = 'Confirmed';
  note(ops, booking.id, `${booking.id}:reserved`, 'Card payment received and stock reserved', now);
}

function entryId(value: string): string {
  const hex = createHash('sha256').update(value).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(12, 15)}-8${hex.slice(15, 18)}-${hex.slice(18, 30)}`;
}
