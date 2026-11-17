import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DoneView } from '../../app/[locale]/book/done-view';
import { today } from '../domain/booking';
import { createMemoryStore } from '../infrastructure/store/memory-store';
import { publicState, type BookingRequest } from '../infrastructure/store/types';
import { BOOKING_CONFIRM_MAX_AGE, bookingConfirmCookie, checkoutBooking, readBookingConfirmation, readReceipt } from './checkout';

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
      house: ['8'], zone: ['54'], termsAccepted:['yes'], policyVersion:['minisplash-customer-policy-v2'],
      tel: [tel],
      email: ['sara@example.com'],
      area: ['West Bay'],
      pin: ['25.285447,51.531040'],
    },
    ...rest,
  };
}

describe('checkout payment automation', () => {
  it('replays the same booking id as one Card online receipt', async () => {
    const store = createMemoryStore();
    try {
      const request = mini();
      const first = await checkoutBooking(store, request);
      const second = await checkoutBooking(store, request);
      expect(first).toEqual({
        ok: true,
        confirm: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
        receipt: {
          id: 'MS-AABBCCDDEE',
          packageName: 'Mini Play',
          date: request.date,
          quote: 1250,
          payment: 'Card online',
        },
      });
      expect(second).toEqual(first);
      if (!first.ok) return;
      expect(await readReceipt(store, request.id, first.confirm)).toEqual(first.receipt);
      expect(await readReceipt(store, request.id, undefined)).toBeNull();
      expect(await readReceipt(store, request.id, 'a'.repeat(43))).toBeNull();
      const loaded = await store.load();
      expect(JSON.stringify(loaded.state)).toContain(first.confirm);
      expect(JSON.stringify(publicState(loaded.state))).not.toContain(first.confirm);
      const after = await store.load();
      expect(after.version).toBeGreaterThanOrEqual(3);
      expect(after.state.bookings.map((booking) => booking.id)).toEqual(['MS-AABBCCDDEE']);
      expect(after.state.operations?.invoices[0]?.entries[0]).toMatchObject({ type: 'payment', method: 'Card online' });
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
      house: ['8'], zone: ['54'], termsAccepted:['yes'], policyVersion:['minisplash-customer-policy-v2'],
          tel: [otherPhone],
          email: ['nora@example.com'],
          area: ['West Bay'],
          pin: ['25.285447,51.531040'],
        },
      });
      const booked = await checkoutBooking(store, first);
      const other = await checkoutBooking(store, second);
      expect(booked.ok).toBe(true);
      expect(other.ok).toBe(true);
      if (!booked.ok || !other.ok) return;
      const stored = JSON.stringify((await store.load()).state);
      expect(stored).toContain('+974 '+otherPhone.replace(/\D/g,'').replace(/^974/,''));
      expect(stored).toContain('nora@example.com');
      expect(await readReceipt(store, 'MS-AAAAAAAAAA', other.confirm)).toBeNull();
      expect(await readBookingConfirmation(store, 'MS-AAAAAAAAAA', [undefined, other.confirm])).toBeNull();
      const confirmed = await readBookingConfirmation(store, 'MS-AAAAAAAAAA', [other.confirm, booked.confirm]);
      expect(confirmed?.invoice?.bookingId).toBe('MS-AAAAAAAAAA');
      expect(confirmed?.token).toBe(booked.confirm);
      const receipt = await readReceipt(store, 'MS-AAAAAAAAAA', booked.confirm);
      expect(receipt).toEqual({
        id: 'MS-AAAAAAAAAA',
        packageName: 'Mini Play',
        date: first.date,
        quote: 1250,
        payment: 'Card online',
      });
      const html = renderToStaticMarkup(<DoneView receipt={receipt} />);
      expect(html).toContain('Card online');
      expect(html).toContain('Your booking and invoice are confirmed.');
      expect(html).not.toContain(otherPhone);
      expect(html).not.toContain('+974 5555 1234');
      expect(html).not.toContain('nora@example.com');
      expect(html).not.toContain('sara@example.com');
      expect(html).not.toContain(booked.confirm);
    } finally {
      store.close();
    }
  });

  it('sets an httpOnly confirmation cookie scoped to the booking flow', () => {
    const token = 'a'.repeat(43);
    expect(bookingConfirmCookie(token, true)).toMatchObject({
      name: 'ms_confirm',
      value: token,
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/book',
      maxAge: BOOKING_CONFIRM_MAX_AGE,
    });
    expect(bookingConfirmCookie(token, false).secure).toBe(false);
  });
});
