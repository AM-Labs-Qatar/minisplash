import { describe, expect, it } from 'vitest';
import { checkoutBooking } from '../booking/checkout';
import { createMemoryStore } from '../infrastructure/store/memory-store';
import { POLICY_VERSION } from '../domain/customer-policy';
import { today } from '../domain/booking';
import { invoiceBalance } from '../operations/model';
import { captureAmount } from './gateway';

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
});
