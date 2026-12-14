import type { ClubBooking, PaymentAttemptRecord } from '../infrastructure/store/types';

export const STUCK_PAYMENT_MS = 60 * 60 * 1000;

export function stuckSadadBookings(bookings: ClubBooking[], attempts: PaymentAttemptRecord[], now: number): ClubBooking[] {
  const due = new Set(attempts.filter((attempt) =>
    attempt.provider === 'sadad'
    && attempt.status !== 'paid'
    && now - attempt.createdAt > STUCK_PAYMENT_MS
  ).map((attempt) => attempt.bookingId));
  return bookings
    .filter((booking) => booking.status === 'Requested' && booking.payment === 'Pending' && due.has(booking.id))
    .sort((left, right) => left.date.localeCompare(right.date) || left.id.localeCompare(right.id));
}
