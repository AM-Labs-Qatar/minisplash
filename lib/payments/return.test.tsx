import { DatabaseSync } from 'node:sqlite';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DoneView } from '../../app/[locale]/book/done-view';
import { checkoutBooking } from '../booking/checkout';
import { today } from '../domain/booking';
import { POLICY_VERSION } from '../domain/customer-policy';
import { createDocumentStore, type SqlDriver, type SqlTx, type SqlValue } from '../infrastructure/store/document-store';
import { createMemoryStore } from '../infrastructure/store/memory-store';
import type { ClubStore } from '../infrastructure/store/types';
import { handlePaymentCallback, handlePaymentWebhook } from './return';
import { formatSadadAmount, sadadChecksum } from './sadad/sadad';

const secret = 'test-secret';
const bookingId = 'MS-AAA1110001';

function env(values: Record<string, string | undefined>): NodeJS.ProcessEnv {
  return { NODE_ENV: 'test', ...values } as NodeJS.ProcessEnv;
}

const sadadEnv = env({
  APP_ENV: 'prod',
  SADAD_MERCHANT_ID: 'MID-TEST',
  SADAD_SECRET_KEY: secret,
  SADAD_PUBLIC_ORIGIN: 'https://preview.example.test',
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function futureDate(days = 40): string {
  const [year, month, day] = today().split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function party() {
  return {
    id: bookingId,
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
  };
}

function useSadad() {
  vi.stubEnv('APP_ENV', 'prod');
  vi.stubEnv('SADAD_MERCHANT_ID', 'MID-TEST');
  vi.stubEnv('SADAD_SECRET_KEY', secret);
  vi.stubEnv('SADAD_PUBLIC_ORIGIN', 'https://preview.example.test');
}

function callbackBody(overrides: Record<string, string> = {}, status = '3'): Record<string, string> {
  const fields: Record<string, string> = {
    ORDERID: bookingId,
    TXNAMOUNT: formatSadadAmount(125000),
    transaction_number: 'txn-9',
    transaction_status: status,
    ...overrides,
  };
  return { ...fields, checksumhash: sadadChecksum(secret, fields) };
}

function webhookBody(extra: Record<string, unknown> = {}, status = '3'): Record<string, unknown> {
  const fields: Record<string, unknown> = {
    websiteRefNo: bookingId,
    txnAmount: formatSadadAmount(125000),
    transactionNumber: 'txn-9',
    transactionStatus: status,
    ...extra,
  };
  return { ...fields, checksumhash: sadadChecksum(secret, fields) };
}

function formRequest(fields: Record<string, string>, url = 'https://preview.example.test/api/payments/callback'): Request {
  return new Request(url, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields).toString(),
  });
}

function jsonRequest(url: string, body: string): Request {
  return new Request(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
  });
}

async function cardCount(store: ClubStore): Promise<number> {
  const loaded = await store.load();
  return loaded.state.operations?.invoices.flatMap((invoice) =>
    invoice.entries.filter((entry) => entry.type === 'payment' && entry.method === 'Card online'),
  ).length ?? 0;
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

describe('payment return', () => {
  it('shows a failed callback page for a bad checksum and writes no payment event', async () => {
    const store = createMemoryStore();
    try {
      useSadad();
      expect((await checkoutBooking(store, party())).ok).toBe(true);
      const fields = callbackBody();
      fields.checksumhash = fields.checksumhash.slice(0, -1) + (fields.checksumhash.endsWith('a') ? 'b' : 'a');
      const response = await handlePaymentCallback(formRequest(fields), store, sadadEnv);
      const html = await response.text();
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toContain('text/html');
      expect(response.headers.get('cache-control')).toBe('no-store');
      const location = response.headers.get('location') ?? '';
      expect(location).toContain(`/book/mini/done/${bookingId}?pay=failed`);
      expect(html).toContain('Payment failed.');
      expect(html).toContain(`http-equiv="refresh" content="0;url=${location}"`);
      expect(html).not.toContain(secret);
      expect(html).not.toContain(fields.checksumhash);
      expect(await store.listPaymentEvents(bookingId)).toHaveLength(0);
      expect(await cardCount(store)).toBe(0);
    } finally {
      store.close();
    }
  });

  it('returns an Arabic callback to the Arabic booking page', async () => {
    const store = createMemoryStore();
    try {
      useSadad();
      expect((await checkoutBooking(store, party())).ok).toBe(true);
      const response = await handlePaymentCallback(
        formRequest(callbackBody(), 'https://preview.example.test/api/payments/callback?lang=ar'),
        store,
        sadadEnv,
      );
      const location = response.headers.get('location') ?? '';
      expect(response.status).toBe(200);
      expect(location).toContain(`/ar/book/mini/done/${bookingId}`);
      expect(location).not.toContain('pay=failed');
      expect(await cardCount(store)).toBe(1);
    } finally {
      store.close();
    }
  });

  it('settles one card payment when the callback and webhook arrive in either order', async () => {
    for (const first of ['callback', 'webhook'] as const) {
      const store = createMemoryStore();
      try {
        useSadad();
        expect((await checkoutBooking(store, party())).ok).toBe(true);
        const callback = () => handlePaymentCallback(formRequest(callbackBody()), store, sadadEnv);
        const webhook = () => handlePaymentWebhook(
          jsonRequest('https://preview.example.test/api/payments/webhook', JSON.stringify(webhookBody())),
          store,
          sadadEnv,
        );
        const responses = first === 'callback' ? [await callback(), await webhook()] : [await webhook(), await callback()];
        expect(responses[0]?.status).toBe(200);
        expect(responses[1]?.status).toBe(200);
        if (first === 'webhook') expect(await responses[0]?.text()).toBe('{"status":"success"}');
        expect(await cardCount(store)).toBe(1);
        expect(await store.listPaymentEvents(bookingId)).toHaveLength(2);
        const repeat = await webhook();
        expect(repeat.status).toBe(200);
        expect(await repeat.text()).toBe('{"status":"success"}');
        expect(await cardCount(store)).toBe(1);
        expect(await store.listPaymentEvents(bookingId)).toHaveLength(2);
      } finally {
        store.close();
      }
    }
  });

  it('accepts a Sadad webhook that is invalid, mismatched, or the wrong amount', async () => {
    const store = createMemoryStore();
    try {
      useSadad();
      expect((await checkoutBooking(store, party())).ok).toBe(true);
      const cases = [
        'not-json',
        JSON.stringify({ checksumhash: 'not-a-signature' }),
        JSON.stringify(webhookBody({ isTestMode: '1' })),
        JSON.stringify(webhookBody({ txnAmount: '0.00' })),
        JSON.stringify(webhookBody({ txnAmount: 'nope' })),
      ];
      for (const body of cases) {
        const response = await handlePaymentWebhook(
          jsonRequest('https://preview.example.test/api/payments/webhook', body),
          store,
          sadadEnv,
        );
        expect(response.status).toBe(200);
        expect(await response.text()).toBe('{"status":"success"}');
      }
      expect(await cardCount(store)).toBe(0);
      expect(await store.listPaymentEvents(bookingId)).toHaveLength(0);
    } finally {
      store.close();
    }
  });

  it('returns a Sadad error only when config or the database fails', async () => {
    const store = createMemoryStore();
    try {
      const wrong = await handlePaymentWebhook(
        jsonRequest('https://preview.example.test/api/payments/webhook', '{}'),
        store,
        env({ APP_ENV: 'staging' }),
      );
      expect(wrong.status).toBe(500);
      expect(await wrong.text()).toBe('{"status":"error"}');

      const missing = await handlePaymentWebhook(
        jsonRequest('https://preview.example.test/api/payments/webhook', JSON.stringify(webhookBody())),
        store,
        env({ APP_ENV: 'prod' }),
      );
      expect(missing.status).toBe(500);
      expect(await missing.text()).toBe('{"status":"error"}');
      const callback = await handlePaymentCallback(formRequest(callbackBody()), store, env({ APP_ENV: 'prod' }));
      expect(callback.status).toBe(200);
      expect(callback.headers.get('cache-control')).toBe('no-store');
      expect(await callback.text()).not.toContain(secret);

      useSadad();
      expect((await checkoutBooking(store, party())).ok).toBe(true);
      const broken: ClubStore = {
        ...store,
        async settlePayment() {
          throw new Error('database down');
        },
      };
      const response = await handlePaymentWebhook(
        jsonRequest('https://preview.example.test/api/payments/webhook', JSON.stringify(webhookBody())),
        broken,
        sadadEnv,
      );
      expect(response.status).toBe(500);
      expect(await response.text()).toBe('{"status":"error"}');
      expect(await store.listPaymentEvents(bookingId)).toHaveLength(0);
    } finally {
      store.close();
    }
  });

  it('keeps the dev mock rejection and does not add a second card charge', async () => {
    const store = createMemoryStore();
    try {
      const booked = await checkoutBooking(store, party());
      expect(booked.ok).toBe(true);
      const unknown = await handlePaymentWebhook(
        jsonRequest('https://preview.example.test/api/payments/webhook', '{}'),
        store,
        env({ APP_ENV: 'dev' }),
      );
      expect(unknown.status).toBe(400);
      expect(await unknown.json()).toEqual({ ok: false, code: 'UNRECOGNIZED_EVENT' });
      const invoice = (await store.load()).state.operations?.invoices[0];
      const paid = await handlePaymentWebhook(
        new Request('https://preview.example.test/api/payments/webhook', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-payment-signature': 'demo' },
          body: JSON.stringify({
            id: 'evt-demo',
            sessionId: 'sess-demo',
            bookingId,
            invoiceNumber: invoice?.number,
            amount: 125000,
            kind: 'paid',
            paymentReference: 'different-ref',
          }),
        }),
        store,
        env({ APP_ENV: 'dev' }),
      );
      expect(paid.status).toBe(200);
      expect(await paid.json()).toEqual({ ok: true });
      expect(await cardCount(store)).toBe(1);
    } finally {
      store.close();
    }
  });

  it('rolls a callback and a webhook back with the booking document', async () => {
    const crashed = crashStore();
    try {
      useSadad();
      expect((await checkoutBooking(crashed.store, party())).ok).toBe(true);
      crashed.arm();
      const callback = await handlePaymentCallback(formRequest(callbackBody()), crashed.store, sadadEnv);
      expect(callback.status).toBe(200);
      expect(callback.headers.get('location')).toContain('pay=failed');
      expect(await crashed.store.listPaymentEvents()).toEqual([]);
      crashed.disarm();
      crashed.arm();
      const webhook = await handlePaymentWebhook(
        jsonRequest('https://preview.example.test/api/payments/webhook', JSON.stringify(webhookBody())),
        crashed.store,
        sadadEnv,
      );
      expect(webhook.status).toBe(500);
      expect(await webhook.text()).toBe('{"status":"error"}');
      expect(await crashed.store.listPaymentEvents()).toEqual([]);
      crashed.disarm();
      const saved = await handlePaymentWebhook(
        jsonRequest('https://preview.example.test/api/payments/webhook', JSON.stringify(webhookBody())),
        crashed.store,
        sadadEnv,
      );
      expect(saved.status).toBe(200);
      expect(await cardCount(crashed.store)).toBe(1);
      expect(await crashed.store.listPaymentEvents(bookingId)).toHaveLength(1);
    } finally {
      crashed.store.close();
    }
  });

  it('shows payment failed on the booking result only while the payment is still pending', () => {
    const pending = renderToStaticMarkup(
      <DoneView receipt={{ id: bookingId, packageName: 'Mini Play', date: futureDate(), quote: 1250, payment: 'Pending' }} notice="failed" />,
    );
    expect(pending).toContain('Payment failed');
    const paid = renderToStaticMarkup(
      <DoneView receipt={{ id: bookingId, packageName: 'Mini Play', date: futureDate(), quote: 1250, payment: 'Card online' }} notice="failed" />,
    );
    expect(paid).toContain('Payment received');
    expect(paid).not.toContain('Payment failed');
  });
});
