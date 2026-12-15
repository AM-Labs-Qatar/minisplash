import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkoutBooking } from '../booking/checkout';
import { createDocumentStore, type SqlDriver, type SqlTx, type SqlValue } from '../infrastructure/store/document-store';
import { createMemoryStore } from '../infrastructure/store/memory-store';
import type { ClubStore, PaymentAttemptStatus, PaymentSettlementInput } from '../infrastructure/store/types';
import { POLICY_VERSION } from '../domain/customer-policy';
import { today } from '../domain/booking';
import { invoiceBalance } from '../operations/model';
import { CHECKOUT_ATTEMPT_LIMIT } from './checkout-limit';
import { captureAmount } from './gateway';
import { unrefundedCardPayments } from './refund-mark';
import { refundCardPayment } from './settle';

afterEach(() => {
  vi.unstubAllEnvs();
});

function futureDate(days = 40): string {
  const [year, month, day] = today().split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

const bookingId = 'MS-AAA1110001';

function party(id = bookingId, days = 40) {
  return {
    id,
    packageId: 'mini',
    date: futureDate(days),
    total: 1250,
    draft: {
      name: ['Sara'],
      email: ['sara@example.com'],
      tel: ['+974 5555 1234'],
      location: ['87'],
      house: ['8'],
      zone: ['54'],
      area: ['West Bay'],
      pin: ['25.285447,51.531040'],
      termsAccepted: ['yes'],
      policyVersion: [POLICY_VERSION],
    },
  };
}

function useSadad() {
  vi.stubEnv('APP_ENV', 'prod');
  vi.stubEnv('SADAD_MERCHANT_ID', 'MID-TEST');
  vi.stubEnv('SADAD_SECRET_KEY', 'test-secret');
  vi.stubEnv('SADAD_PUBLIC_ORIGIN', 'https://preview.example.test');
}

function notice(
  channel: 'callback' | 'webhook',
  reference: string,
  outcome: 'paid' | 'failed',
  attempt: PaymentAttemptStatus,
  amountFils: number | null,
): PaymentSettlementInput {
  return {
    channel,
    bookingId,
    eventKey: `${channel}:${reference}:${outcome}`,
    reference,
    outcome,
    attempt,
    amountFils,
    now: Date.now(),
  };
}

function cardPayments(store: ClubStore) {
  return store.load().then((loaded) =>
    loaded.state.operations?.invoices.flatMap((invoice) =>
      invoice.entries.filter((entry) => entry.type === 'payment' && entry.method === 'Card online'),
    ) ?? [],
  );
}

function crashStore() {
  const db = new DatabaseSync(':memory:');
  let crash = false;
  let sawEvent = false;
  const driver: SqlDriver = {
    async migrate(sql) {
      db.exec(sql);
    },
    async transaction<T>(run: (tx: SqlTx) => Promise<T>): Promise<T> {
      db.exec('BEGIN IMMEDIATE');
      try {
        const value = await run({
          async get(sql: string, args: readonly SqlValue[] = []) {
            return db.prepare(sql).get(...args);
          },
          async all(sql: string, args: readonly SqlValue[] = []) {
            return db.prepare(sql).all(...args);
          },
          async run(sql: string, args: readonly SqlValue[] = []) {
            if (sql.includes('payment_event')) sawEvent = true;
            if (crash && sawEvent && sql.includes('UPDATE club_document')) throw new Error('crash');
            return Number(db.prepare(sql).run(...args).changes);
          },
        });
        db.exec('COMMIT');
        return value;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    close() {
      db.close();
    },
  };
  return {
    store: createDocumentStore(driver),
    arm() {
      crash = true;
      sawEvent = false;
    },
    disarm() {
      crash = false;
    },
  };
}

describe('payment settle', () => {
  it('issues an invoice and posts Card online for the capture amount', async () => {
    const store = createMemoryStore();
    try {
      const result = await checkoutBooking(store, {
        id: 'MS-AAA1110001',
        packageId: 'mini',
        date: futureDate(),
        total: 1250,
        draft: {
          name: ['Sara'],
          email: ['sara@example.com'],
          tel: ['+974 5555 1234'],
          location: ['87'],
          house: ['8'],
          zone: ['54'],
          area: ['West Bay'],
          pin: ['25.285447,51.531040'],
          termsAccepted: ['yes'],
          policyVersion: [POLICY_VERSION],
        },
      });
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.receipt.payment).toBe('Card online');
      const invoice = (await store.load()).state.operations!.invoices[0]!;
      expect(invoiceBalance(invoice, invoice.issued)).toMatchObject({
        status: 'Settled',
        paid: captureAmount(invoice.total),
        balance: 0,
      });
      expect(invoice.entries[0]?.method).toBe('Card online');
    } finally {
      store.close();
    }
  });

  it('returns a Sadad form in prod and does not charge or confirm', async () => {
    vi.stubEnv('APP_ENV', 'prod');
    vi.stubEnv('SADAD_MERCHANT_ID', 'MID-TEST');
    vi.stubEnv('SADAD_SECRET_KEY', 'test-secret');
    vi.stubEnv('SADAD_PUBLIC_ORIGIN', 'https://preview.example.test');
    const store = createMemoryStore();
    try {
      const result = await checkoutBooking(store, {
        id: 'MS-AAA1110001',
        packageId: 'mini',
        date: futureDate(),
        total: 1250,
        language: 'ar',
        draft: {
          name: ['Sara'],
          email: ['sara@example.com'],
          tel: ['+974 5555 1234'],
          location: ['87'],
          house: ['8'],
          zone: ['54'],
          area: ['West Bay'],
          pin: ['25.285447,51.531040'],
          termsAccepted: ['yes'],
          policyVersion: [POLICY_VERSION],
        },
      });
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.payUrl).toBeUndefined();
      expect(result.payForm).toMatchObject({
        action: 'https://sadadqa.com/webpurchase',
        method: 'POST',
      });
      expect(result.payForm?.fields.ORDER_ID).toBe('MS-AAA1110001');
      expect(result.payForm?.fields.SADAD_WEBCHECKOUT_PAGE_LANGUAGE).toBe('arb');
      expect(result.payForm?.fields.CALLBACK_URL).toBe('https://preview.example.test/api/payments/callback?lang=ar');
      expect(result.payForm?.fields.signature).toMatch(/^[a-f0-9]{64}$/);
      expect(JSON.stringify(result)).not.toContain('test-secret');
      expect(result.receipt.payment).toBe('Pending');
      const saved = await store.load();
      expect(saved.state.bookings[0]?.status).toBe('Requested');
      expect(saved.state.operations?.invoices ?? []).toHaveLength(0);
    } finally {
      store.close();
    }
  });

  it('refuses prod checkout before saving a booking when Sadad is not configured', async () => {
    vi.stubEnv('APP_ENV', 'prod');
    const store = createMemoryStore();
    try {
      const result = await checkoutBooking(store, {
        id: 'MS-AAA1110001',
        packageId: 'mini',
        date: futureDate(),
        total: 1250,
        draft: {
          name: ['Sara'],
          email: ['sara@example.com'],
          tel: ['+974 5555 1234'],
          location: ['87'],
          house: ['8'],
          zone: ['54'],
          area: ['West Bay'],
          pin: ['25.285447,51.531040'],
          termsAccepted: ['yes'],
          policyVersion: [POLICY_VERSION],
        },
      });
      expect(result).toEqual({ ok: false, status: 503, message: 'Card payment is not available.' });
      expect((await store.load()).state.bookings).toEqual([]);
    } finally {
      store.close();
    }
  });

  it('returns 429 for an extra checkout on the same key and does not save it', async () => {
    const store = createMemoryStore();
    const key = 'settle-limit';
    try {
      for (let index = 0; index < CHECKOUT_ATTEMPT_LIMIT; index += 1) {
        const result = await checkoutBooking(store, {
          id: `MS-${index.toString(16).padStart(10, '0').toUpperCase()}`,
          packageId: 'mini',
          date: futureDate(40 + index),
          total: 1250,
          draft: {
            name: ['Sara'],
            email: ['sara@example.com'],
            tel: ['+974 5555 1234'],
            location: ['87'],
            house: ['8'],
            zone: ['54'],
            area: ['West Bay'],
            pin: ['25.285447,51.531040'],
            termsAccepted: ['yes'],
            policyVersion: [POLICY_VERSION],
          },
        }, undefined, key);
        expect(result.ok).toBe(true);
      }
      const blocked = await checkoutBooking(store, {
        id: 'MS-FFFFFFFFFF',
        packageId: 'mini',
        date: futureDate(90),
        total: 1250,
        draft: {
          name: ['Sara'],
          email: ['sara@example.com'],
          tel: ['+974 5555 1234'],
          location: ['87'],
          house: ['8'],
          zone: ['54'],
          area: ['West Bay'],
          pin: ['25.285447,51.531040'],
          termsAccepted: ['yes'],
          policyVersion: [POLICY_VERSION],
        },
      }, undefined, key);
      expect(blocked).toEqual({ ok: false, status: 429, message: 'Too many checkout attempts. Try again shortly.' });
      const ids = (await store.load()).state.bookings.map((booking) => booking.id);
      expect(ids).not.toContain('MS-FFFFFFFFFF');
      expect(ids).toHaveLength(CHECKOUT_ATTEMPT_LIMIT);
    } finally {
      store.close();
    }
  });

  it('records one charge and one payment event when the same demo checkout repeats', async () => {
    const store = createMemoryStore();
    try {
      const request = party();
      for (let time = 0; time < 10; time += 1) {
        const result = await checkoutBooking(store, request);
        expect(result.ok).toBe(true);
      }
      expect(await cardPayments(store)).toHaveLength(1);
      expect(await store.listPaymentEvents(bookingId)).toHaveLength(1);
      expect((await store.load()).state.bookings).toHaveLength(1);
    } finally {
      store.close();
    }
  });

  it('does not settle a zero, negative, or unparseable amount', async () => {
    const store = createMemoryStore();
    try {
      useSadad();
      expect((await checkoutBooking(store, party())).ok).toBe(true);
      for (const amountFils of [0, -1, null]) {
        const result = await store.settlePayment(notice('callback', `bad-${String(amountFils)}`, 'paid', 'paid', amountFils));
        expect(result.ok).toBe(true);
        if (result.ok) expect(result.settled).toBe(false);
      }
      expect(await cardPayments(store)).toHaveLength(0);
      expect(await store.listPaymentEvents(bookingId)).toHaveLength(0);
      expect((await store.load()).state.bookings[0]?.status).toBe('Requested');
    } finally {
      store.close();
    }
  });

  it('flags an amount that does not match the attempt and does not settle it', async () => {
    const store = createMemoryStore();
    try {
      useSadad();
      expect((await checkoutBooking(store, party())).ok).toBe(true);
      const result = await store.settlePayment(notice('callback', 'txn-short', 'paid', 'paid', 100));
      expect(result.ok && result.settled).toBe(false);
      expect(result.ok && result.flagged).toBe('amount_mismatch');
      expect(await cardPayments(store)).toHaveLength(0);
      const saved = await store.load();
      expect(saved.state.bookings[0]?.status).toBe('Requested');
      expect(saved.state.operations?.activity.some((row) => row.text.includes('does not match'))).toBe(true);
      expect((await store.listPaymentAttempts())[0]?.status).toBe('started');
    } finally {
      store.close();
    }
  });

  it('records a paid notice on a cancelled booking in the ledger so staff can refund it', async () => {
    const store = createMemoryStore();
    try {
      useSadad();
      expect((await checkoutBooking(store, party())).ok).toBe(true);
      await store.operate({ id: randomUUID(), type: 'cancel', bookingId }, 'Staff', Date.now());
      const result = await store.settlePayment(notice('webhook', 'txn-cancel', 'paid', 'paid', 125000));
      expect(result.ok && result.flagged).toBe('manual_refund');
      expect(result.ok && result.receipt.payment).toBe('Payment received');
      await store.settlePayment(notice('callback', 'txn-cancel', 'paid', 'paid', 125000));
      const cards = await cardPayments(store);
      expect(cards).toEqual([expect.objectContaining({ amount: 125000 })]);
      const invoice = (await store.load()).state.operations!.invoices.at(-1)!;
      expect(unrefundedCardPayments(invoice.entries)).toHaveLength(1);
      const refund = await refundCardPayment(store, { bookingId, paymentId: cards[0]!.id, amount: 125000, reason: 'Booking cancelled' });
      expect(refund.ok).toBe(true);
      const saved = await store.load();
      expect(unrefundedCardPayments(saved.state.operations!.invoices.at(-1)!.entries)).toEqual([]);
      expect(saved.state.bookings[0]?.status).toBe('Cancelled');
      expect(saved.state.bookings[0]?.payment).toBe('Payment received');
      expect(saved.state.operations?.activity.some((row) => row.text === 'Payment received on a cancelled booking. Refund in the Sadad portal, then mark refunded.')).toBe(true);
    } finally {
      store.close();
    }
  });

  it('records a paid notice when an overlapping booking took the last stock and flags it for a refund', async () => {
    const store = createMemoryStore(true);
    try {
      useSadad();
      await store.operate({ id: randomUUID(), type: 'import-workbook' }, 'Staff');
      const first = 'MS-AAA1110001';
      const second = 'MS-BBB2220002';
      expect((await checkoutBooking(store, party(first))).ok).toBe(true);
      // A second pending booking for the same date and the same last units of stock,
      // with its own Sadad form open, as when staff entered it by hand.
      const one = await store.load();
      const two = structuredClone(one.state);
      two.bookings.push({ ...structuredClone(two.bookings[0]!), id: second });
      await store.save(one.version, two);
      await store.ensurePaymentAttempt({ bookingId: second, provider: 'sadad', amountFils: 125000, now: Date.now() });

      const paid = (id: string, reference: string, channel: 'callback' | 'webhook' = 'webhook'): PaymentSettlementInput => ({
        channel, bookingId: id, eventKey: `${channel}:${reference}:paid`, reference,
        outcome: 'paid', attempt: 'paid', amountFils: 125000, now: Date.now(),
      });
      const won = await store.settlePayment(paid(first, 'txn-first'));
      expect(won.ok && won.settled).toBe(true);
      const lost = await store.settlePayment(paid(second, 'txn-second'));
      expect(lost.ok).toBe(true);
      if (!lost.ok) return;
      expect(lost.settled).toBe(false);
      expect(lost.flagged).toBe('manual_refund');
      expect(lost.receipt.payment).toBe('Payment received');
      expect(lost.receipt.confirmed).toBeUndefined();
      const repeat = await store.settlePayment(paid(second, 'txn-second'));
      expect(repeat.ok && repeat.receipt.payment).toBe('Payment received');
      const callback = await store.settlePayment(paid(second, 'txn-second', 'callback'));
      expect(callback.ok && callback.receipt.payment).toBe('Payment received');

      const saved = await store.load();
      const ops = saved.state.operations!;
      expect(saved.state.bookings.find((row) => row.id === first)?.status).toBe('Confirmed');
      const loser = saved.state.bookings.find((row) => row.id === second);
      expect(loser?.status).toBe('Requested');
      expect(loser?.payment).toBe('Payment received');
      expect(ops.reservations.filter((row) => row.bookingId === second && row.phase !== 'released')).toEqual([]);
      const events = await store.listPaymentEvents(second);
      expect(events).toHaveLength(2);
      expect(events.filter((row) => row.flag === 'manual_refund')).toHaveLength(1);
      const invoice = ops.invoices.filter((row) => row.bookingId === second).at(-1)!;
      expect(unrefundedCardPayments(invoice.entries)).toEqual([expect.objectContaining({ remaining: 125000 })]);
      expect(ops.activity.filter((row) => row.bookingId === second && row.text.startsWith('Payment received but the stock'))).toHaveLength(1);
    } finally {
      store.close();
    }
  });

  it('leaves one ledger entry when callback and webhook arrive in either order', async () => {
    for (const first of ['callback', 'webhook'] as const) {
      const store = createMemoryStore();
      try {
        useSadad();
        expect((await checkoutBooking(store, party())).ok).toBe(true);
        const second = first === 'callback' ? 'webhook' : 'callback';
        await store.settlePayment(notice(first, 'txn-9', 'paid', 'paid', 125000));
        await store.settlePayment(notice(second, 'txn-9', 'paid', 'paid', 125000));
        await store.settlePayment(notice(first, 'txn-9', 'paid', 'paid', 125000));
        expect(await cardPayments(store)).toHaveLength(1);
        expect(await store.listPaymentEvents(bookingId)).toHaveLength(2);
        expect((await store.listPaymentAttempts())[0]?.status).toBe('paid');
      } finally {
        store.close();
      }
    }
  });

  it('settles a later paid callback after a failed callback for the same transaction', async () => {
    const store = createMemoryStore();
    try {
      useSadad();
      expect((await checkoutBooking(store, party())).ok).toBe(true);
      await store.settlePayment(notice('callback', 'txn-upgrade', 'failed', 'processing', 125000));
      expect(await cardPayments(store)).toHaveLength(0);
      const paid = await store.settlePayment(notice('callback', 'txn-upgrade', 'paid', 'paid', 125000));
      expect(paid.ok && paid.settled).toBe(true);
      await store.settlePayment(notice('callback', 'txn-upgrade', 'paid', 'paid', 125000));
      expect(await cardPayments(store)).toHaveLength(1);
      expect((await store.listPaymentAttempts())[0]?.status).toBe('paid');
    } finally {
      store.close();
    }
  });

  it('lets a failed attempt become paid and ignores a repeat of the paid event', async () => {
    const store = createMemoryStore();
    try {
      useSadad();
      expect((await checkoutBooking(store, party())).ok).toBe(true);
      await store.settlePayment(notice('callback', 'txn-1', 'failed', 'failed', 125000));
      expect(await cardPayments(store)).toHaveLength(0);
      expect((await store.listPaymentAttempts())[0]?.status).toBe('failed');
      const paid = await store.settlePayment(notice('webhook', 'txn-1', 'paid', 'paid', 125000));
      expect(paid.ok && paid.settled).toBe(true);
      await store.settlePayment(notice('webhook', 'txn-1', 'paid', 'paid', 125000));
      expect(await cardPayments(store)).toHaveLength(1);
      expect((await store.listPaymentAttempts())[0]?.status).toBe('paid');
      const again = await store.settlePayment(notice('callback', 'txn-later', 'failed', 'failed', 125000));
      expect(again.ok && again.settled).toBe(false);
      expect((await store.listPaymentAttempts())[0]?.status).toBe('paid');
      expect(await cardPayments(store)).toHaveLength(1);
    } finally {
      store.close();
    }
  });

  it('rolls the booking write and the payment event back together', async () => {
    const crashed = crashStore();
    try {
      crashed.arm();
      await expect(checkoutBooking(crashed.store, party())).rejects.toThrow('crash');
      crashed.disarm();
      expect((await crashed.store.load()).state.bookings).toEqual([]);
      expect(await crashed.store.listPaymentEvents()).toEqual([]);
      const result = await checkoutBooking(crashed.store, party());
      expect(result.ok).toBe(true);
      expect(await cardPayments(crashed.store)).toHaveLength(1);
      expect(await crashed.store.listPaymentEvents(bookingId)).toHaveLength(1);
    } finally {
      crashed.store.close();
    }
  });
});
