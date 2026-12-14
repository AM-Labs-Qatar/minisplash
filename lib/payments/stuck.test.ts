import { describe, expect, it } from 'vitest';
import type { ClubBooking, PaymentAttemptRecord } from '../infrastructure/store/types';
import { STUCK_PAYMENT_MS, stuckSadadBookings } from './stuck';

const now = 1_700_000_000_000;

function booking(overrides: Partial<ClubBooking> = {}): ClubBooking {
  return { id: 'MS-AAA1110001', date: '2026-12-20', status: 'Requested', payment: 'Pending', packageId: 'mini', ...overrides };
}

function attempt(overrides: Partial<PaymentAttemptRecord> = {}): PaymentAttemptRecord {
  return {
    bookingId: 'MS-AAA1110001',
    provider: 'sadad',
    amountFils: 125000,
    status: 'started',
    createdAt: now - STUCK_PAYMENT_MS - 1,
    updatedAt: now - STUCK_PAYMENT_MS - 1,
    ...overrides,
  };
}

describe('stuck Sadad payments', () => {
  it('lists a pending request whose Sadad attempt is older than 60 minutes', () => {
    expect(stuckSadadBookings([booking()], [attempt()], now).map((row) => row.id)).toEqual(['MS-AAA1110001']);
  });

  it('hides a fresh attempt, a paid attempt, and anything that is no longer pending', () => {
    const rows = [
      booking(),
      booking({ id: 'MS-BBB2220002' }),
      booking({ id: 'MS-CCC3330003', status: 'Confirmed' }),
      booking({ id: 'MS-DDD4440004', payment: 'Card online' }),
    ];
    const attempts = [
      attempt({ createdAt: now - STUCK_PAYMENT_MS, updatedAt: now - STUCK_PAYMENT_MS }),
      attempt({ bookingId: 'MS-BBB2220002', status: 'paid' }),
      attempt({ bookingId: 'MS-CCC3330003' }),
      attempt({ bookingId: 'MS-DDD4440004' }),
      attempt({ bookingId: 'MS-EEE5550005', provider: 'demo' }),
    ];
    expect(stuckSadadBookings(rows, attempts, now)).toEqual([]);
  });
});
