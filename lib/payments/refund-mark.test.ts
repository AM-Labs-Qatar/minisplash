import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkoutBooking } from '../booking/checkout';
import { today } from '../domain/booking';
import { POLICY_VERSION } from '../domain/customer-policy';
import { createMemoryStore } from '../infrastructure/store/memory-store';
import { SADAD_REFUND_INSTRUCTION, unrefundedCardPayments } from './refund-mark';
import { refundCardPayment } from './settle';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function futureDate(): string {
  const [year, month, day] = today().split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day + 40)).toISOString().slice(0, 10);
}

describe('card refund mark', () => {
  it('writes one ledger refund and one activity line without calling the network', async () => {
    const store = createMemoryStore();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      const booked = await checkoutBooking(store, {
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
      expect(booked.ok).toBe(true);
      vi.stubEnv('APP_ENV', 'prod');
      vi.stubEnv('SADAD_MERCHANT_ID', 'MID-TEST');
      vi.stubEnv('SADAD_SECRET_KEY', 'test-secret');
      vi.stubEnv('SADAD_PUBLIC_ORIGIN', 'https://preview.example.test');
      const before = await store.load();
      const invoice = before.state.operations?.invoices[0];
      const payment = invoice?.entries.find((entry) => entry.type === 'payment' && entry.method === 'Card online');
      expect(payment).toBeTruthy();
      const input = {
        bookingId: 'MS-AAA1110001',
        paymentId: payment!.id,
        amount: payment!.amount,
        reason: 'Customer cancelled',
      };
      expect((await refundCardPayment(store, input)).ok).toBe(true);
      expect((await refundCardPayment(store, input)).ok).toBe(false);
      const saved = await store.load();
      const entries = saved.state.operations?.invoices[0]?.entries ?? [];
      expect(entries.filter((entry) => entry.type === 'refund')).toHaveLength(1);
      expect(saved.state.operations?.activity.filter((row) => row.text.startsWith('Recorded refund'))).toHaveLength(1);
      expect(unrefundedCardPayments(entries)).toEqual([]);
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(SADAD_REFUND_INSTRUCTION).toBe('Refund in the Sadad portal, then mark refunded.');
    } finally {
      store.close();
    }
  });
});
