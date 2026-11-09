import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DoneView } from '../../app/book/done-view';
import { today } from '../domain';
import { createMemoryStore } from '../store/memory-store';
import type { BookingRequest } from '../store/types';
import { checkoutBooking, readReceipt } from './checkout';

function futureDate(days = 40): string {
  const [year, month, day] = today().split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function mini(overrides: Partial<BookingRequest> & { tel?: string } = {}): BookingRequest {
  const { tel = '+974 5555 1234', ...rest } = overrides;
  return {
    id: 'MS-AABBCCDDEE',
    packageId: 'mini',
    date: futureDate(),
    total: 1250,
    draft: {
      name: ['Sara'],
      location: ['87'],
      house: ['8'], zone: ['54'], termsAccepted:['yes'], policyVersion:['minisplash-customer-policy-v1'],
      tel: [tel],
      email: ['sara@example.com'],
      area: ['West Bay'],
      pin: ['25.285447,51.531040'],
    },
    ...rest,
  };
}

describe('simulated checkout', () => {
  it('replays the same booking id as one Simulated receipt', async () => {
    const store = createMemoryStore();
    try {
      const request = mini();
      const first = await checkoutBooking(store, request);
      const second = await checkoutBooking(store, request);
      expect(first).toEqual({
        ok: true,
        receipt: {
          id: 'MS-AABBCCDDEE',
          packageName: 'Mini Play',
          date: request.date,
          quote: 1250,
          payment: 'Simulated',
        },
      });
      expect(second).toEqual(first);
      const after = await store.load();
      expect(after.version).toBe(2);
      expect(after.state.bookings.map((booking) => booking.id)).toEqual(['MS-AABBCCDDEE']);
    } finally {
      store.close();
    }
  });

  it('rejects a mismatched total and writes nothing', async () => {
    const store = createMemoryStore();
    try {
      const result = await checkoutBooking(store, mini({ total: 1 }));
      expect(result).toEqual({
        ok: false,
        status: 409,
        message: 'The total changed. Go back to review your booking.',
      });
      const after = await store.load();
      expect(after.version).toBe(1);
      expect(after.state.bookings).toEqual([]);
    } finally {
      store.close();
    }
  });

  it('rejects a second booking that reuses the same item keys on that date', async () => {
    const store = createMemoryStore();
    try {
      const date = futureDate();
      const first = await checkoutBooking(store, mini({ date }));
      expect(first.ok).toBe(true);
      const second = await checkoutBooking(store, mini({ id: 'MS-1122334455', date, tel: '+974 4444 0000' }));
      expect(second.ok).toBe(false);
      if (!second.ok) {
        expect(second.status).toBe(409);
        expect(second.message).toMatch(/unavailable|no longer available/i);
      }
      const after = await store.load();
      expect(after.state.bookings.map((booking) => booking.id)).toEqual(['MS-AABBCCDDEE']);
    } finally {
      store.close();
    }
  });

  it('confirmation html for one booking omits the other customer phone', async () => {
    const store = createMemoryStore();
    const otherPhone = '+974 4444 0000';
    try {
      const first = mini({ id: 'MS-AAAAAAAAAA', date: futureDate(40), tel: '+974 5555 1234' });
      const second = mini({
        id: 'MS-BBBBBBBBBB',
        date: futureDate(80),
        draft: {
          name: ['Nora'],
          location: ['87'],
      house: ['8'], zone: ['54'], termsAccepted:['yes'], policyVersion:['minisplash-customer-policy-v1'],
          tel: [otherPhone],
          email: ['nora@example.com'],
          area: ['West Bay'],
          pin: ['25.285447,51.531040'],
        },
      });
      expect((await checkoutBooking(store, first)).ok).toBe(true);
      expect((await checkoutBooking(store, second)).ok).toBe(true);
      const stored = JSON.stringify((await store.load()).state);
      expect(stored).toContain('+974 '+otherPhone.replace(/\D/g,'').replace(/^974/,''));
      expect(stored).toContain('nora@example.com');
      const receipt = await readReceipt(store, 'MS-AAAAAAAAAA');
      expect(receipt).toEqual({
        id: 'MS-AAAAAAAAAA',
        packageName: 'Mini Play',
        date: first.date,
        quote: 1250,
        payment: 'Simulated',
      });
      const html = renderToStaticMarkup(<DoneView receipt={receipt} />);
      expect(html).toContain('Simulated');
      expect(html).toContain('No money was charged.');
      expect(html).not.toContain(otherPhone);
      expect(html).not.toContain('+974 5555 1234');
      expect(html).not.toContain('nora@example.com');
      expect(html).not.toContain('sara@example.com');
    } finally {
      store.close();
    }
  });
});
