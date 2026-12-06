import type { ClubBooking, ClubState } from '../infrastructure/store/types';
import { StoreError } from '../infrastructure/store/types';
import type { Operation } from '../operations/commands';

export const STAFF_ROLES = ['management', 'event-supervisor', 'setup-team'] as const;
export type StaffRole = typeof STAFF_ROLES[number];
export type StaffIdentity = { id: string; username: string; name: string; role: StaffRole };
export type StaffUser = StaffIdentity & { passwordHash: string; enabled: boolean; revision: string; createdAt: string };
export type BookingCrew = { supervisors: string[]; setup: string[] };
export const ROLE_LABELS: Record<StaffRole, string> = {
  management: 'Management', 'event-supervisor': 'Event supervisor', 'setup-team': 'Setup team',
};

export function isStaffRole(value: unknown): value is StaffRole {
  return STAFF_ROLES.some(role => role === value);
}

export function assignedTo(booking: ClubBooking, staff: StaffIdentity): boolean {
  if (staff.role === 'management') return true;
  return (staff.role === 'event-supervisor' ? booking.crew?.supervisors : booking.crew?.setup)?.includes(staff.id) ?? false;
}

export function assertBookingAccess(staff: StaffIdentity, booking: ClubBooking | undefined): asserts booking is ClubBooking {
  // Do not reveal whether a booking outside this person's schedule exists.
  if (!booking || !assignedTo(booking, staff)) throw new StoreError('Booking not found in your schedule.', 404);
}

export function canOperate(staff: StaffIdentity, command: Operation, state: ClubState): boolean {
  if (staff.role === 'management') return true;
  if ((command.type === 'stock-details' || command.type === 'stock') &&
      (command.item.imageUrl !== undefined || command.item.customerImageEdited !== undefined)) return false;
  if (staff.role === 'setup-team' && ['stock', 'stock-details', 'count', 'movement', 'condition', 'resolve', 'recipe', 'buffers', 'import-workbook'].includes(command.type)) return true;
  if (!('bookingId' in command) || !command.bookingId) return false;
  const booking = state.bookings.find(row => row.id === command.bookingId);
  if (!booking || !assignedTo(booking, staff)) return false;
  if (command.type === 'remark') return true;
  if (staff.role === 'event-supervisor') return command.type === 'onsite' && (command.step === 'party-start' || command.step === 'party-end');
  return command.type === 'fulfil' || command.type === 'return'
    || (command.type === 'onsite' && command.step === 'setup');
}

export function assertOperationAccess(staff: StaffIdentity, command: Operation, state: ClubState): void {
  // Resolve the current role inside the write transaction so revocation cannot race a save.
  if (staff.id !== 'legacy-management') {
    const current = state.staffUsers?.find(user => user.id === staff.id && user.enabled);
    if (!current || current.role !== staff.role || current.username !== staff.username) throw new StoreError('Your account changed. Sign in again.', 403);
  }
  if (!canOperate(staff, command, state)) throw new StoreError('Your role cannot perform this action on this booking.', 403);
}
