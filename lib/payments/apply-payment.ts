import { createHash } from 'node:crypto';
import { bookingDaySchedule } from '../operations/customer-stock';
import { buildReservation } from '../operations/fulfillment';
import { appendEntry, issueInvoice } from '../operations/billing';
import { emptyOperations, invoiceBalance, type Invoice, type Reservation } from '../operations/model';
import { demand } from '../operations/stock';
import { StoreError, type BookingReceipt, type ClubBooking, type ClubState, type PaymentAttemptRecord, type PaymentAttemptStatus, type PaymentSettlementInput } from '../infrastructure/store/types';
import { filsFromQuoteQar } from './sadad/sadad';
import { captureAmount } from './gateway';

const CARD_ONLINE = 'Card online';
const AMOUNT_FLAG = 'Payment amount does not match this booking. Review it before recording a sale.';
const CANCELLED_FLAG = 'Payment received on a cancelled booking. Refund in the Sadad portal, then mark refunded.';
const STOCK_FLAG = 'Payment received but the stock is no longer free for this booking. Free the stock and confirm, or refund in the Sadad portal, then mark refunded.';
const RECEIVED = 'Payment received';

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
    return flagAmount(state, booking, fact, attempt.status, payment);
  }
  const cancelled = booking.status === 'Cancelled';
  if (!cancelled && (attempt.status === 'paid' || hasCardPayment(state, booking.id))) {
    const held = booking.payment === RECEIVED;
    return { ...hold, settled: !held, recordEvent: true, customerPayment: held ? RECEIVED : CARD_ONLINE, nextStatus: 'paid' };
  }

  const next = structuredClone(state);
  const ops = next.operations ??= emptyOperations();
  const live = next.bookings.find((row) => row.id === booking.id)!;
  const posted = postCardPayment(next, live, fact.amountFils, fact.now);
  if (cancelled) return holdForRefund(state, next, live, posted, 'manual_refund', CANCELLED_FLAG, fact.now);
  if (ops.workbookUsage && !reservePaidStock(next, live, fact.now)) {
    return holdForRefund(state, next, live, posted, 'stock_unavailable', STOCK_FLAG, fact.now);
  }
  if (!ops.workbookUsage) note(ops, live.id, `${live.id}:card`, 'Card payment received', fact.now);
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

function flagAmount(
  state: ClubState,
  booking: ClubBooking,
  fact: PaymentFact,
  nextStatus: PaymentAttemptStatus,
  customerPayment: string,
): PaymentDecision {
  const next = structuredClone(state);
  const ops = next.operations ??= emptyOperations();
  const changed = note(ops, booking.id, `${booking.id}:amount_mismatch`, AMOUNT_FLAG, fact.now);
  return {
    state: changed ? next : state,
    changed,
    settled: false,
    flagged: 'amount_mismatch',
    customerPayment,
    nextStatus,
    recordEvent: true,
  };
}

/** The customer paid but the booking cannot go ahead: keep the ledger entry and flag it for a staff refund. */
function holdForRefund(
  state: ClubState,
  next: ClubState,
  live: ClubBooking,
  posted: boolean,
  reason: 'manual_refund' | 'stock_unavailable',
  text: string,
  now: number,
): PaymentDecision {
  const paymentChanged = live.payment !== RECEIVED;
  live.payment = RECEIVED;
  const changed = note(next.operations!, live.id, `${live.id}:${reason}`, text, now) || paymentChanged || posted;
  return {
    state: changed ? next : state,
    changed,
    settled: false,
    flagged: 'manual_refund',
    customerPayment: RECEIVED,
    nextStatus: 'paid',
    recordEvent: true,
  };
}

/** Posts the captured amount as Card online once per booking. Returns true when it added the entry. */
function postCardPayment(state: ClubState, booking: ClubBooking, amountFils: number, now: number): boolean {
  if (hasCardPayment(state, booking.id)) return false;
  const ops = state.operations ??= emptyOperations();
  const invoice = openInvoice(ops, booking, now);
  const amount = Math.min(amountFils, invoiceBalance(invoice, invoice.issued).balance);
  if (amount <= 0) return false;
  appendEntry(ops, invoice, {
    id: entryId(`card:${booking.id}`),
    type: 'payment',
    amount,
    method: CARD_ONLINE,
    reference: `card:${booking.id}`,
    actor: 'Website',
    at: new Date(now).toISOString(),
  }, invoice.issued);
  return true;
}

function note(ops: ReturnType<typeof emptyOperations>, bookingId: string, id: string, text: string, now: number): boolean {
  if (ops.activity.some((row) => row.id === id)) return false;
  ops.activity.push({ id, at: new Date(now).toISOString(), actor: 'Website', text, bookingId });
  return true;
}

function openInvoice(ops: ReturnType<typeof emptyOperations>, booking: ClubBooking, now: number): Invoice {
  const existing = ops.invoices.filter((row) => row.bookingId === booking.id).at(-1);
  if (existing && !invoiceBalance(existing, existing.issued).voided) return existing;
  // Staff cannot invoice a cancelled booking, but a payment captured while it was
  // being cancelled still needs an invoice so the refund control can record it.
  const invoiceable = booking.status === 'Cancelled' ? { ...booking, status: 'Requested' as const } : booking;
  return issueInvoice(ops, invoiceable, booking.date, now);
}

function hasCardPayment(state: ClubState, bookingId: string): boolean {
  return Boolean(state.operations?.invoices.some((invoice) =>
    invoice.bookingId === bookingId && invoice.entries.some((row) => row.type === 'payment' && row.method === CARD_ONLINE),
  ));
}

/** False when the stock is no longer free. The customer has already paid, so the caller flags it for staff. */
function reservePaidStock(state: ClubState, booking: ClubBooking, now: number): boolean {
  const ops = state.operations;
  if (!ops?.workbookUsage || booking.status === 'Cancelled') return true;
  const held = ops.reservations.some((row) => row.bookingId === booking.id && row.phase !== 'released');
  if (!held) {
    let hold: Reservation;
    try {
      hold = buildReservation(
        state,
        ops,
        booking,
        bookingDaySchedule(booking.date, booking.eventTime),
        demand(booking, ops),
        now,
      );
    } catch (error) {
      if (error instanceof StoreError) return false;
      throw error;
    }
    ops.reservations.push(hold);
  }
  booking.stockTracked = true;
  booking.status = 'Confirmed';
  note(ops, booking.id, `${booking.id}:reserved`, 'Card payment received and stock reserved', now);
  return true;
}

function entryId(value: string): string {
  const hex = createHash('sha256').update(value).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(12, 15)}-8${hex.slice(15, 18)}-${hex.slice(18, 30)}`;
}
