import { customerImage } from '../../domain/product-images';
import { bookingDaySchedule, customerStock } from '../../operations/customer-stock';
import { buildReservation } from '../../operations/fulfillment';
import { emptyOperations } from '../../operations/model';
import { packageStockOptions } from '../../operations/package-stock';
import { demand } from '../../operations/stock';
import { randomBytes } from 'node:crypto';
import { packageBenefits } from '../../domain/catalog';
import {POLICY_VERSION} from '../../domain/customer-policy';
import {
  availability,
  bookingDetails,
  bookingQuote,
  dataView,
  parseIsoDate,
  sellableItems,
  today,
  validDetails,
} from '../../domain/booking';
import { toPublicWarehouse, warehouseCovers } from '../../operations/booking-stock';
import type { AdminRequest, AvailabilityRequest, BookingReceipt, BookingRequest, ClubState, DaySnapshot } from './types';
import { StoreError } from './types';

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
        payment: typeof duplicate.payment === 'string' ? duplicate.payment : 'Pending',
        ...(duplicate.stockTracked ? { confirmed: true } : {}),
      },
    };
  }
  const checkoutState = state.operations?.workbookUsage ? { ...state, stockBlocks: customerStock(state) } : state;
  const pkg = state.packages.find((item) => item.id === packageId);
  const quoteView = {
    ...checkoutState,
    warehouse: toPublicWarehouse(state.operations, state.bookings),
  };
  if (!pkg || availability(quoteView, date) !== 'Available') {
    throw new StoreError('That date or package is no longer available.', 409);
  }
  const view = dataView(draft);
  if(view.get('termsAccepted')!=='yes'||view.get('policyVersion')!==POLICY_VERSION) throw new StoreError('Check the following box to accept the customer policy.',400);
  const issue = validDetails(view);
  const quoted = bookingQuote(pkg, quoteView, draft, date);
  if (issue || quoted.errors.length) throw new StoreError(issue || quoted.errors.join(' '), 409);
  const warehouse = quoteView.warehouse;
  if (warehouse && !warehouseCovers(warehouse, [{ key: `package:${packageId}`, quantity: 1 }, ...quoted.inventorySources], date)) {
    throw new StoreError('Not enough stock is free for this package on your date.', 409);
  }
  if (total !== quoted.total) throw new StoreError('The total changed. Go back to review your booking.', 409);
  const fields = bookingDetails(view, quoted.delivery);
  const receipt: BookingReceipt = {
    id,
    packageName: pkg.name,
    date,
    quote: quoted.total,
    payment: 'Pending',
  };
  const confirm = randomBytes(32).toString('base64url');
  const next = structuredClone(state);
  const booking: ClubState['bookings'][number] = {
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
  };
  const ops = next.operations;
  if (ops?.workbookUsage) {
    // The demo simulates one full charge. Reserve atomically with the booking.
    const now = Date.now();
    const hold = buildReservation(next, ops, booking, bookingDaySchedule(date, booking.eventTime), demand(booking, ops), now);
    ops.reservations.push(hold);
    booking.stockTracked = true;
    booking.status = 'Confirmed';
    receipt.confirmed = true;
    ops.activity.push({ id: id + ':checkout', at: new Date(now).toISOString(), actor: 'Website', text: 'Full payment simulated and stock reserved', bookingId: id });
  }
  next.bookings.push(booking);
  return { state: next, receipt, confirm, changed: true };
}

export function applyAvailability(state: ClubState, input: AvailabilityRequest): ClubState {
  if (!input || !Array.isArray(input.changes) || input.changes.length === 0 || input.changes.length > 90) {
    throw new StoreError('No valid availability changes.', 400);
  }
  const next = structuredClone(state);
  const items = new Set(sellableItems(next).map((item) => item.id));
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
  if (!input || !Array.isArray(input.packages) || !isRecord(input.custom)) {
    throw new StoreError('Invalid dashboard update.', 400);
  }
  const next = structuredClone(state);
  const ops = next.operations ?? emptyOperations();
  const stockOptions = packageStockOptions(ops);
  function mapAddition(name: string) {
    const recipe = stockOptions.get(name);
    if (!recipe) throw new StoreError(`${name} must be available in Inventory before it can be added.`, 400);
    ops.recipes[`item:${name}`] = recipe;
    next.operations = ops;
  }
  for (const pkg of input.packages) {
    const previous = state.packages.find(item => item.id === pkg.id);
    if (pkg.coverItem && pkg.coverItem !== previous?.coverItem && !ops.stock.some(item => item.name === pkg.coverItem && customerImage(item))) {
      throw new StoreError('Choose a cover image from Inventory.', 400);
    }
    const before = previous ? packageBenefits(previous) : [];
    const after = packageBenefits(pkg);
    if (!previous || before.join('|') !== after.join('|')) {
      const key = 'package:' + pkg.id;
      const setup = ops.recipes[key] ?? [];
      const removedSkus = new Set(before.filter(name => !after.includes(name)).flatMap(name => (ops.recipes['item:' + name] ?? []).map(part => part.sku)));
      const withBenefits = setup.filter(part => !removedSkus.has(part.sku));
      for (const name of after.filter(name => !before.includes(name))) {
        for (const part of ops.recipes['item:' + name] ?? []) {
          if (!withBenefits.some(row => row.sku === part.sku)) withBenefits.push({ ...part });
        }
      }
      ops.recipes[key] = withBenefits;
      next.operations = ops;
    }
    const existing = new Set([...previous?.fixed ?? [], ...previous?.groups.flatMap(group => group.options) ?? []]);
    const additions = [...pkg.fixed, ...pkg.groups.flatMap(group => group.options)].filter(name => !existing.has(name));
    for (const name of new Set(additions)) mapAddition(name);
  }
  for (const category of ['basics', 'features', 'seating'] as const) {
    const existing = new Set(state.custom[category].map(item => item.name));
    for (const item of input.custom[category]) if (!existing.has(item.name)) mapAddition(item.name);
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
