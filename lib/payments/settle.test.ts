import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkoutBooking } from '../booking/checkout';
import { createMemoryStore } from '../infrastructure/store/memory-store';
import { POLICY_VERSION } from '../domain/customer-policy';
import { today } from '../domain/booking';
import { invoiceBalance } from '../operations/model';
import { CHECKOUT_ATTEMPT_LIMIT } from './checkout-limit';
import { captureAmount } from './gateway';

afterEach(() => {
  vi.unstubAllEnvs();
});

function futureDate(days = 40): string {
  const [year, month, day] = today().split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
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
});
