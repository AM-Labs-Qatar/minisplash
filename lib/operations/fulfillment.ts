import { itemKey, parseIsoDate, today } from '../domain/booking';
import type { ClubBooking, ClubState } from '../infrastructure/store/types';
import { requireCondition } from './guard';
import type { Operations, Quantity, Reservation, Schedule } from './model';
import { availableStock, getStock, isQuantity } from './stock';

export function validateSchedule(schedule: Schedule): number[] {
  const format = /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d$/;
  const values = [schedule.eventTime, schedule.delivery, schedule.collection];
  requireCondition(values.every(value => format.test(value) && parseIsoDate(value.slice(0, 10))), 'Enter valid Qatar event, delivery and collection times.');
  const times = values.map(value => Date.parse(value + ':00+03:00'));
  requireCondition(times[1]! <= times[0]! && times[0]! < times[2]!, 'Delivery must be at or before the event, and collection must follow it.');
  requireCondition(times[2]! - times[1]! <= 31 * 86400000, 'A reservation can span at most 31 days.');
  return times;
}

export function assertDayAvailability(
  state: ClubState,
  ops: Operations,
  booking: ClubBooking,
  from: number,
  until: number,
  blockedItems: Set<string>,
) {
  for (let day = Date.parse(today(new Date(from))); day <= Date.parse(today(new Date(until - 1))); day += 86400000) {
    const date = new Date(day).toISOString().slice(0, 10);
    const legacyCollision = state.bookings.some(other => other.id !== booking.id && other.date === date &&
      other.status === 'Confirmed' && !ops.reservations.some(hold => hold.bookingId === other.id && hold.phase !== 'released') &&
      (!other.items || other.items.some(item => blockedItems.has(item))));
    requireCondition(!legacyCollision, `An older confirmed booking overlaps this stock on ${date}. Schedule that booking to review its reservation.`, 409);
    const block = state.daily[date];
    const closed = state.blocks.some(entry => entry.date === date) || block?.packages?.includes(booking.packageId);
    requireCondition(!closed && !block?.items?.some(item => blockedItems.has(item)), `Staff availability blocks this reservation on ${date}.`, 409);
  }
}

export function buildReservation(state: ClubState, ops: Operations, booking: ClubBooking, schedule: Schedule, items: Quantity[], now: number): Reservation {
  const [, delivery, collection] = validateSchedule(schedule);
  const from = delivery! - ops.setup * 60000;
  const until = collection! + ops.turnaround * 60000;
  const blockedItems = new Set([...booking.items ?? [], ...items.map(row => itemKey(getStock(ops, row.sku).name))]);
  assertDayAvailability(state, ops, booking, from, until, blockedItems);
  for (const row of items) {
    const stock = getStock(ops, row.sku);
    requireCondition(isQuantity(row.quantity) && row.quantity > 0, 'Enter valid reservation quantities.');
    requireCondition(availableStock(ops, stock, from, until, now, booking.id) >= row.quantity, `Insufficient available stock for ${stock.name}.`, 409);
  }
  return { bookingId: booking.id, from, until, turnaround: ops.turnaround, phase: 'reserved', items };
}
