import { randomBytes } from 'node:crypto';
import {POLICY_VERSION} from '../../domain/customer-policy';
import {
  availability,
  bookingDetails,
  bookingQuote,
  canRestore,
  dataView,
  inventory,
  parseIsoDate,
  today,
  validDetails,
} from '../../domain/booking';
import type { AdminRequest, AvailabilityRequest, BookingReceipt, BookingRequest, ClubState, DaySnapshot } from './types';
import { StoreError } from './types';

const STATUSES = new Set(['Requested', 'Confirmed', 'Completed', 'Cancelled']);

export type BookingOutcome = {
  state: ClubState;
  receipt: BookingReceipt;
  confirm: string;
  changed: boolean;
};

export function applyBooking(state: ClubState, input: BookingRequest): BookingOutcome {
  const { id, packageId, date, draft, total } = input ?? {};
  if (typeof id !== 'string' || !/^MS-[A-F0-9]{10}$/.test(id) || !knownDate(date) || !validDraft(draft) || typeof total !== 'number') {
    throw new StoreError('Invalid booking request.', 400);
  }
  const duplicate = state.bookings.find((booking) => booking.id === id);
  if (duplicate) {
    return {
      state,
      changed: false,
      confirm: typeof duplicate.confirmToken === 'string' ? duplicate.confirmToken : '',
      receipt: {
        id: duplicate.id,
        packageName: duplicate.packageName ?? '',
        date: duplicate.date,
        quote: typeof duplicate.quote === 'number' ? duplicate.quote : 0,
        payment: 'Simulated',
      },
    };
  }
  const pkg = state.packages.find((item) => item.id === packageId);
  if (!pkg || availability(state, date) !== 'Available') {
    throw new StoreError('That date or package is no longer available.', 409);
  }
  const view = dataView(draft);
  if(view.get('termsAccepted')!=='yes'||view.get('policyVersion')!==POLICY_VERSION) throw new StoreError('Check the following box to accept the customer policy.',400);
  const issue = validDetails(view);
  const quoted = bookingQuote(pkg, state, draft, date);
  if (issue || quoted.errors.length) throw new StoreError(issue || quoted.errors.join(' '), 409);
  if (total !== quoted.total) throw new StoreError('The total changed. Go back to review your booking.', 409);
  const fields = bookingDetails(view, quoted.delivery);
  const receipt: BookingReceipt = {
    id,
    packageName: pkg.name,
    date,
    quote: quoted.total,
    payment: 'Simulated',
  };
  const confirm = randomBytes(32).toString('base64url');
  const next = structuredClone(state);
  next.bookings.push({
    ...receipt,
    createdAt: new Date().toISOString(),
    confirmToken: confirm,
    packageId,
    status: 'Requested',
    lines: quoted.lines,
    chosen: quoted.chosen,
    items: quoted.items,
    inventorySources: quoted.inventorySources,
    eventTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(view.get('eventTime') ?? '') ? view.get('eventTime')! : undefined,
    ...fields,
  });
  return { state: next, receipt, confirm, changed: true };
}

export function applyAvailability(state: ClubState, input: AvailabilityRequest): ClubState {
  if (!input || !Array.isArray(input.changes) || input.changes.length === 0 || input.changes.length > 90) {
    throw new StoreError('No valid availability changes.', 400);
  }
  const next = structuredClone(state);
  const items = new Set(inventory(next).map((item) => item.id));
  const packages = new Set(next.packages.map((item) => item.id));
  for (const change of input.changes) {
    const after = change?.after;
    const date = change?.date;
    if (!knownDate(date) || date < today() || typeof after?.closed !== 'boolean' || !knownIds(after.items, items) || !knownIds(after.packages, packages)) {
      throw new StoreError('Invalid availability changes.', 400);
    }
    if (JSON.stringify(daySnapshot(next, date)) !== JSON.stringify(change.before)) {
      throw new StoreError('Another staff member changed this date. Refresh and review before saving.', 409);
    }
    next.blocks = next.blocks.filter((block) => block.date !== date);
    if (after.closed) next.blocks.push({ date });
    if (after.items.length || after.packages.length) {
      next.daily[date] = { items: [...new Set(after.items)], packages: [...new Set(after.packages)] };
    } else {
      delete next.daily[date];
    }
  }
  return next;
}

export function applyAdmin(state: ClubState, input: AdminRequest): ClubState {
  if (!input || !Array.isArray(input.packages) || !isRecord(input.custom) || !Array.isArray(input.bookings)) {
    throw new StoreError('Invalid dashboard update.', 400);
  }
  const next = structuredClone(state);
  for (const booking of next.bookings) {
    const status = input.bookings.find((item) => item.id === booking.id)?.status;
    if (!status || !STATUSES.has(status)) throw new StoreError('Invalid booking status.', 400);
    if (next.operations && booking.status !== status) throw new StoreError('Use the booking fulfillment screen to change booking status.', 409);
    if (booking.status === 'Cancelled' && status !== 'Cancelled' && !canRestore(next, booking)) {
      throw new StoreError('The items for that booking are no longer available.', 409);
    }
    booking.status = status;
  }
  next.packages = input.packages;
  next.custom = input.custom;
  return next;
}

export function daySnapshot(state: ClubState, date: string): DaySnapshot {
  const day = state.daily[date];
  return {
    closed: state.blocks.some((block) => block.date === date),
    packages: [...(day?.packages ?? [])],
    items: [...(day?.items ?? [])],
  };
}

function knownDate(value: unknown): value is string {
  return typeof value === 'string' && parseIsoDate(value) !== null;
}

function knownIds(value: unknown, allowed: Set<string>): value is string[] {
  return Array.isArray(value) && value.every((id) => typeof id === 'string' && allowed.has(id));
}

function validDraft(draft: unknown): draft is Record<string, string[]> {
  if (!isRecord(draft)) return false;
  return Object.values(draft).every(
    (value) => Array.isArray(value) && value.length <= 20 && value.every((item) => typeof item === 'string' && item.length <= 600),
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
