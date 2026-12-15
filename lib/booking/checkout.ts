import { createHash, timingSafeEqual } from 'node:crypto';
import { allowCheckout } from '../payments/checkout-limit';
import { PaymentConfigError, paymentGateway, type PaymentForm } from '../payments';
import { settleCheckoutPayment } from '../payments/settle';
import { invoiceBalance } from '../operations/model';
import { StaleVersionError, StoreError, type BookedClub, type BookingReceipt, type BookingRequest, type ClubStore } from '../infrastructure/store/types';

export const BOOKING_CONFIRM_COOKIE = 'ms_confirm';
export const BOOKING_CONFIRM_MAX_AGE = 60 * 60 * 24 * 7;

const CONFIRM_TOKEN = /^[A-Za-z0-9_-]{43}$/;

export type CheckoutResult =
  | { ok: true; receipt: BookingReceipt; confirm: string; payUrl?: string; payForm?: PaymentForm }
  | { ok: false; status: number; message: string };

export type BookingConfirmCookie = {
  name: typeof BOOKING_CONFIRM_COOKIE;
  value: string;
  httpOnly: true;
  secure: boolean;
  sameSite: 'lax';
  path: '/book';
  maxAge: number;
};

export async function checkoutBooking(
  store: ClubStore,
  raw: unknown,
  urls?: { successUrl: string; cancelUrl: string },
  limitKey?: string,
): Promise<CheckoutResult> {
  if (!isBookingRequest(raw)) return { ok: false, status: 400, message: 'Invalid booking request.' };
  if (limitKey !== undefined && !allowCheckout(limitKey)) {
    return { ok: false, status: 429, message: 'Too many checkout attempts. Try again shortly.' };
  }
  let gateway;
  try {
    gateway = paymentGateway();
  } catch (error) {
    if (error instanceof PaymentConfigError) {
      return { ok: false, status: 503, message: 'Card payment is not available.' };
    }
    throw error;
  }
  try {
    if (gateway.provider === 'sadad') {
      const booked = await writeBooking(store, raw);
      const origin = urls ?? { successUrl: '/', cancelUrl: '/' };
      const settled = await settleCheckoutPayment(store, booked, origin, {
        mobile: raw.draft.tel?.[0] ?? '',
        language: requestLanguage(raw),
      });
      return {
        ok: true,
        receipt: settled.receipt,
        confirm: booked.confirm,
        ...(settled.payUrl ? { payUrl: settled.payUrl } : {}),
        ...(settled.payForm ? { payForm: settled.payForm } : {}),
      };
    }
    return await demoCheckout(store, raw);
  } catch (error) {
    if (error instanceof StoreError) return { ok: false, status: error.status, message: error.message };
    if (error instanceof PaymentConfigError) return { ok: false, status: 503, message: 'Card payment is not available.' };
    throw error;
  }
}

export async function readReceipt(store: ClubStore, id: string, confirm: string | undefined): Promise<BookingReceipt | null> {
  return (await readBookingConfirmation(store, id, [confirm]))?.receipt ?? null;
}

export async function readBookingConfirmation(store: ClubStore, id: string, tokens: Array<string | undefined>) {
  if (!/^MS-[A-F0-9]{10}$/.test(id) || !tokens.some(token => CONFIRM_TOKEN.test(token ?? ''))) return null;
  const { state } = await store.load();
  const booking = state.bookings.find(item => item.id === id);
  if (!booking) return null;
  const token = tokens.find(candidate => confirmMatches(booking.confirmToken, candidate));
  if (!token) return null;
  const invoice = state.operations?.invoices.filter((row) => row.bookingId === id).at(-1);
  const payment = invoice
    ? invoiceBalance(invoice, invoice.issued).status === 'Settled'
      ? 'Card online'
      : invoiceBalance(invoice, invoice.issued).status
    : typeof booking.payment === 'string'
      ? booking.payment
      : 'Pending';
  const receipt: BookingReceipt = {
    id: booking.id,
    packageName: booking.packageName ?? '',
    date: booking.date,
    quote: typeof booking.quote === 'number' ? booking.quote : 0,
    payment,
    ...(booking.stockTracked ? { confirmed: true } : {}),
  };
  return { booking, receipt, invoice, token };
}

export function bookingConfirmCookie(token: string, production: boolean): BookingConfirmCookie {
  return {
    name: BOOKING_CONFIRM_COOKIE,
    value: token,
    httpOnly: true,
    secure: production,
    sameSite: 'lax',
    path: '/book',
    maxAge: BOOKING_CONFIRM_MAX_AGE,
  };
}

function confirmMatches(expected: string | undefined, presented: string | undefined): boolean {
  if (!expected || !presented || !CONFIRM_TOKEN.test(expected) || !CONFIRM_TOKEN.test(presented)) return false;
  const left = createHash('sha256').update(expected).digest();
  const right = createHash('sha256').update(presented).digest();
  return timingSafeEqual(left, right);
}

async function demoCheckout(store: ClubStore, input: BookingRequest): Promise<CheckoutResult> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const snapshot = await store.load();
    try {
      const settled = await store.settlePayment({
        channel: 'demo',
        book: { expectedVersion: snapshot.version, input },
        now: Date.now(),
      });
      if (!settled.ok) return settled;
      return { ok: true, receipt: settled.receipt, confirm: settled.confirm };
    } catch (error) {
      if (error instanceof StaleVersionError && attempt === 0) continue;
      throw error;
    }
  }
  throw new StaleVersionError();
}

async function writeBooking(store: ClubStore, input: BookingRequest): Promise<BookedClub> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const snapshot = await store.load();
    try {
      return await store.book(snapshot.version, {
        id: input.id,
        packageId: input.packageId,
        date: input.date,
        draft: input.draft,
        total: input.total,
      });
    } catch (error) {
      if (error instanceof StaleVersionError && attempt === 0) continue;
      throw error;
    }
  }
  throw new StaleVersionError();
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function requestLanguage(value: BookingRequest): string {
  const language = (value as BookingRequest & { language?: unknown }).language;
  return typeof language === 'string' && language.trim() ? language.trim() : 'en';
}

function isBookingRequest(value: unknown): value is BookingRequest {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== 'string' || typeof record.packageId !== 'string' || typeof record.date !== 'string') return false;
  if (typeof record.total !== 'number' || !Number.isFinite(record.total)) return false;
  if (typeof record.draft !== 'object' || record.draft === null || Array.isArray(record.draft)) return false;
  return Object.values(record.draft).every(isStringList);
}
