import { randomUUID } from 'node:crypto';
import { availability, bookingQuote, today, type AppState } from '../domain/booking';
import { qatarLocalToUtcIso } from '../domain/qatar-time';
import { assertDemoAllowed } from '../infrastructure/guard-error';
import { daySnapshot } from '../infrastructure/store/commands';
import {
  StaleVersionError,
  StoreError,
  type AdminRequest,
  type AvailabilityRequest,
  type ClubState,
  type ClubStore,
  type DaySnapshot,
} from '../infrastructure/store/types';
import { ADDONS, blankPackage, CUSTOM_GROUPS, PACKAGE_BENEFITS, type CustomMenu, type PartyPackage } from '../domain/catalog';
import { applyDemoStockHeadroom } from '../operations/catalog-stock';
import type { Operation } from '../operations/commands';

import { BOOKING_STATUSES } from '../domain/booking';
export { BOOKING_STATUSES };
export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export const STAFF_DEMO_BOOKING_ID = 'MS-DEC0DECAFE';
const DEMO_SEED_IDS = [
  STAFF_DEMO_BOOKING_ID,
  'MS-AAA1110001',
  'MS-BBB2220002',
  'MS-CCC3330003',
  'MS-DDD4440004',
  'MS-EEE5550005',
  'MS-FFF6660006',
] as const;
export const DASHBOARD_CONFLICT = 'The dashboard changed. Refresh before saving again.';

export type DeskResult =
  | { ok: true; version: number }
  | { ok: false; status: number; message: string };

export type PackageEdit = {
  id: string;
  name: string;
  description: string;
  insurance: number;
  hidden: boolean;
  price: number | null;
  offerPrice?: number | null;
  fixed: string[];
  groups: Record<string, string[]>;
  choiceGroups?: PartyPackage["groups"];
  recommendedAddons?: string[];
  age?: string;
  highlight?: string;
  benefits?: string[];
  coverItem?: string;
  coverPhoto?: string | null;
};

export type CustomEdit = {
  basics: number[];
  features: number[];
  seating: number[];
  menu?: Pick<CustomMenu, "basics" | "features" | "seating" | "limits">;
  service: number;
  inside: number;
  outside: number;
  games: number;
  chair: number;
};

function demoDraft(index: number, area: string, overrides: Record<string, string[]>): Record<string, string[]> {
  // Synthetic fixture only. The pin is a rounded city-centre coordinate.
  return {
    name: [`Demo Customer ${index}`],
    location: ['1'],
    house: ['1'],
    zone: ['1'],
    termsAccepted: ['yes'],
    policyVersion: ['minisplash-customer-policy-v2'],
    tel: [String(50_000_000 + index)],
    email: [`demo-${index}@example.test`],
    area: [area],
    pin: ['25.29,51.53'],
    eventTime: ['15:00'],
    ...overrides,
  };
}

export function staffDate(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00Z`));
}

export function staffMonthTitle(year: number, monthIndex: number): string {
  return new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(year, monthIndex, 1)),
  );
}

export { formatQar as staffMoney } from '../booking/wizard';

export function holdState(state: ClubState): AppState {
  return {
    packages: state.packages,
    custom: state.custom,
    blocks: state.blocks,
    daily: state.daily,
    bookings: state.bookings.map(({ id, date, packageId, status, items, stockTracked }) => ({
      id,
      date,
      packageId,
      status,
      items,
      ...(stockTracked ? {stockTracked} : {}),
    })),
  };
}

export function stageHolds<T extends { blocks: AppState['blocks']; daily: AppState['daily'] }>(
  state: T,
  changes: AvailabilityRequest['changes'],
): T {
  const touched = new Set(changes.map((change) => change.date));
  const blocks = state.blocks.filter((block) => !touched.has(block.date));
  const daily: AppState['daily'] = { ...state.daily };
  for (const date of touched) delete daily[date];
  for (const change of changes) {
    if (change.after.closed) blocks.push({ date: change.date });
    if (change.after.packages.length || change.after.items.length) {
      daily[change.date] = { packages: [...change.after.packages], items: [...change.after.items] };
    }
  }
  return { ...state, blocks, daily };
}

export function toggleHold(
  changes: AvailabilityRequest['changes'],
  persisted: DaySnapshot,
  date: string,
  kind: 'day' | 'packages' | 'items',
  id: string,
): AvailabilityRequest['changes'] {
  const existing = changes.find((change) => change.date === date);
  const before = copyHold(existing?.before ?? persisted);
  const after = copyHold(existing?.after ?? before);
  if (kind === 'day') after.closed = !after.closed;
  else after[kind] = after[kind].includes(id) ? after[kind].filter((item) => item !== id) : [...after[kind], id];
  const rest = changes.filter((change) => change.date !== date);
  if (JSON.stringify(before) === JSON.stringify(after)) return rest;
  return [...rest, { date, before, after }];
}

export function patchPackage(packages: PartyPackage[], edit: PackageEdit): PartyPackage[] {
  const current = packages.find((pkg) => pkg.id === edit.id);
  if (!current) throw new StoreError('Invalid dashboard update.', 400);
  const name = edit.name.trim();
  const description = edit.description.trim();
  if (!name || name.length > 45 || !description || description.length > 160) {
    throw new StoreError('Enter a package name and description.', 400);
  }
  if (!money(edit.insurance)) throw new StoreError('Invalid dashboard update.', 400);
  const next = structuredClone(current);
  next.name = name;
  next.description = description;
  next.insurance = edit.insurance;
  next.hidden = edit.hidden;
  if (edit.age !== undefined) {
    if (edit.age.trim().length > 28) throw new StoreError('Enter a shorter age range.', 400);
    next.age = edit.age.trim();
  }
  if (edit.highlight !== undefined) {
    if (edit.highlight.trim().length > 65) throw new StoreError('Enter a shorter package highlight.', 400);
    next.highlight = edit.highlight.trim();
  }
  if (edit.benefits) {
    if (edit.benefits.some(value => !PACKAGE_BENEFITS.some(benefit => benefit === value))) {
      throw new StoreError('Choose listed setup and staffing benefits.', 400);
    }
    next.benefits = [...new Set(edit.benefits)];
  }
  if (edit.coverItem !== undefined) {
    if (edit.coverItem.length > 100) throw new StoreError('Choose an inventory cover image.', 400);
    next.coverItem = edit.coverItem;
  }
  if(edit.recommendedAddons!==undefined){
    const allowed=new Set(ADDONS.map(item=>item.name));
    if(edit.recommendedAddons.some(name=>!allowed.has(name))) throw new StoreError('Choose listed add-ons.',400);
    next.recommendedAddons=[...new Set(edit.recommendedAddons)].slice(0,4);
  }
  if (edit.choiceGroups) {
    const ids = new Set<string>();
    if (edit.choiceGroups.length > 30) throw new StoreError('Use up to 30 choice groups.', 400);
    next.groups = edit.choiceGroups.map((group) => {
      const label = group.name.trim();
      const options = [...new Set(group.options)];
      if (!/^(pool|ride|machine|inflatables|choice-[a-z0-9-]{1,40})$/.test(group.id)
        || ids.has(group.id) || !label || label.length > 60
        || !Number.isInteger(group.min) || !Number.isInteger(group.max)
        || group.min < 0 || group.max < Math.max(1, group.min) || group.max > Math.min(20, options.length)) {
        throw new StoreError('Give each choice group a name and valid pick limits for its items.', 400);
      }
      ids.add(group.id);
      return { id: group.id, name: label, min: group.min, max: group.max, options,
        item: current.groups.find(existing => existing.id === group.id)?.item ?? '' };
    });
  } else for (const group of next.groups) {
    const options = [...new Set(edit.groups[group.id] ?? [])];
    if (options.length < group.max) throw new StoreError(`Add at least ${group.max} options for ${group.name}.`, 400);
    group.options = options;
  }
  if (next.id !== 'custom') {
    if (edit.price == null || !money(edit.price)) throw new StoreError('Invalid dashboard update.', 400);
    const offer = edit.offerPrice === undefined ? next.offerPrice : edit.offerPrice;
    if (offer != null && (!money(offer) || offer >= edit.price)) {
      throw new StoreError('Offer price must be lower than the regular price.', 400);
    }
    next.price = edit.price;
    if (offer == null) delete next.offerPrice;
    else next.offerPrice = offer;
  }
  if (next.id !== 'custom' || edit.choiceGroups) next.fixed = [...new Set(edit.fixed)];
  if (next.id.startsWith('package-') && !next.hidden && !next.fixed.length && !next.groups.length) {
    throw new StoreError('Add included items or a choice group before publishing.', 400);
  }
  return packages.map((pkg) => (pkg.id === edit.id ? next : pkg));
}

export function patchCustom(custom: CustomMenu, edit: CustomEdit): CustomMenu {
  const next = structuredClone(custom);
  for (const { id: key } of CUSTOM_GROUPS) {
    if (edit.menu) {
      const items = edit.menu[key];
      const limits = edit.menu.limits?.[key];
      if (!limits || !Number.isInteger(limits.min) || !Number.isInteger(limits.max)
        || limits.min < 0 || limits.max < limits.min || limits.max > Math.min(20, items.length)
        || (key === 'seating' && (limits.min !== 0 || limits.max > 1))
        || new Set(items.map(item => item.name)).size !== items.length
        || items.some(item => !item.name || !money(item.price))) {
        throw new StoreError('Review the custom menu prices and pick limits.', 400);
      }
      next[key] = items;
      (next.limits ??= {})[key] = limits;
      continue;
    }
    const prices = edit[key];
    if (prices.length !== next[key].length || prices.some((price) => !money(price))) {
      throw new StoreError('Invalid dashboard update.', 400);
    }
    next[key].forEach((item, index) => {
      const price = prices[index];
      if (price == null) throw new StoreError('Invalid dashboard update.', 400);
      item.price = price;
    });
  }
  for (const key of ['service', 'inside', 'outside', 'games', 'chair'] as const) {
    if (!money(edit[key])) throw new StoreError('Invalid dashboard update.', 400);
    next[key] = edit[key];
  }
  return next;
}

export async function ensureDemoRequest(store: ClubStore): Promise<void> {
  assertDemoAllowed();
  let snapshot = await store.load();
  const have = new Set(snapshot.state.bookings.map((booking) => booking.id));
  if (DEMO_SEED_IDS.every((id) => have.has(id))) return;

  const mini = snapshot.state.packages.find((item) => item.id === 'mini');
  if (!mini) return;

  // Give warehouse stock enough headroom for confirms in the in-memory desk.
  const stocked = structuredClone(snapshot.state);
  if (applyDemoStockHeadroom(stocked)) {
    snapshot = await store.save(snapshot.version, stocked);
  }

  const party = (index: number, area: string, extras: Record<string, string[]> = {}) =>
    demoDraft(index, area, extras);

  async function bookOne(
    id: string,
    packageId: string,
    daysAhead: number,
    draft: Record<string, string[]>,
  ): Promise<boolean> {
    if (have.has(id)) return false;
    snapshot = await store.load();
    const pkg = snapshot.state.packages.find((item) => item.id === packageId);
    if (!pkg) return false;
    const date = shiftDate(today(), daysAhead);
    if (availability(snapshot.state, date) !== 'Available') return false;
    const quoted = bookingQuote(pkg, snapshot.state, draft, date);
    if (quoted.errors.length) return false;
    snapshot = await store.book(snapshot.version, { id, packageId, date, draft, total: quoted.total });
    have.add(id);
    return true;
  }

  async function run(operation: Operation): Promise<void> {
    snapshot = await store.operate(operation, 'demo-seed');
  }

  const op = (operation: Record<string, unknown>): Operation => ({ id: randomUUID(), ...operation }) as Operation;

  async function advance(id: string, steps: () => Promise<void>): Promise<void> {
    try {
      await steps();
    } catch (error) {
      console.error(`Mini Splash demo seed failed for ${id}`, error instanceof Error ? error.message : error);
    }
  }

  const scheduleFor = (daysAhead: number) => {
    const date = shiftDate(today(), daysAhead);
    return {
      eventTime: qatarLocalToUtcIso(date, '15:00'),
      delivery: qatarLocalToUtcIso(date, '14:00'),
      collection: qatarLocalToUtcIso(date, '19:00'),
    };
  };

  // 1) Fresh request — unscheduled
  await bookOne(STAFF_DEMO_BOOKING_ID, 'mini', 14, party(1, 'West Bay'));

  // 2) Scheduled request — ready to confirm
  await advance('MS-AAA1110001', async () => {
    if (!(await bookOne('MS-AAA1110001', 'mini', 7, party(2, 'The Pearl', { eventTime: ['16:00'] })))) return;
    await run(op({ type: 'schedule', bookingId: 'MS-AAA1110001', schedule: scheduleFor(7) }));
  });

  // 3) Confirmed with stock reserved
  await advance('MS-BBB2220002', async () => {
    if (!(await bookOne('MS-BBB2220002', 'mini', 10, party(3, 'Lusail Marina')))) return;
    await run(op({ type: 'schedule', bookingId: 'MS-BBB2220002', schedule: scheduleFor(10) }));
    await run(op({ type: 'confirm', bookingId: 'MS-BBB2220002' }));
  });

  // 4) Confirmed + unpaid invoice
  await advance('MS-CCC3330003', async () => {
    if (!(await bookOne('MS-CCC3330003', 'mini', 5, party(4, 'Al Sadd')))) return;
    await run(op({ type: 'schedule', bookingId: 'MS-CCC3330003', schedule: scheduleFor(5) }));
    await run(op({ type: 'confirm', bookingId: 'MS-CCC3330003' }));
    await run(op({ type: 'invoice', bookingId: 'MS-CCC3330003', due: shiftDate(today(), 5) }));
  });

  // 5) Part-paid invoice
  await advance('MS-DDD4440004', async () => {
    if (!(await bookOne('MS-DDD4440004', 'mini', 12, party(5, 'The Pearl', { eventTime: ['14:30'] })))) return;
    await run(op({ type: 'schedule', bookingId: 'MS-DDD4440004', schedule: scheduleFor(12) }));
    await run(op({ type: 'confirm', bookingId: 'MS-DDD4440004' }));
    await run(op({ type: 'invoice', bookingId: 'MS-DDD4440004', due: shiftDate(today(), 12) }));
    const total = snapshot.state.bookings.find((row) => row.id === 'MS-DDD4440004')?.quote ?? 0;
    await run(op({
      type: 'entry',
      bookingId: 'MS-DDD4440004',
      entry: { type: 'payment', amount: Math.round(total * 50), method: 'Bank transfer', reference: 'SEED-DEPOSIT-1' },
    }));
  });

  // 6) Settled + packed for delivery
  await advance('MS-EEE5550005', async () => {
    if (!(await bookOne('MS-EEE5550005', 'mini', 3, party(6, 'West Bay')))) return;
    await run(op({ type: 'schedule', bookingId: 'MS-EEE5550005', schedule: scheduleFor(3) }));
    await run(op({ type: 'confirm', bookingId: 'MS-EEE5550005' }));
    await run(op({ type: 'invoice', bookingId: 'MS-EEE5550005', due: shiftDate(today(), 3) }));
    const total = snapshot.state.bookings.find((row) => row.id === 'MS-EEE5550005')?.quote ?? 0;
    await run(op({
      type: 'entry',
      bookingId: 'MS-EEE5550005',
      entry: { type: 'payment', amount: Math.round(total * 100), method: 'Cash', reference: 'SEED-PAID-1' },
    }));
    const packedSkus = snapshot.state.operations?.reservations.find(row => row.bookingId === 'MS-EEE5550005')?.items.map(row => row.sku) ?? [];
    await run(op({ type: 'fulfil', bookingId: 'MS-EEE5550005', phase: 'packed', packedSkus }));
  });

  // 7) Cancelled
  await advance('MS-FFF6660006', async () => {
    if (!(await bookOne('MS-FFF6660006', 'mini', 21, party(7, 'Msheireb')))) return;
    await run(op({ type: 'schedule', bookingId: 'MS-FFF6660006', schedule: scheduleFor(21) }));
    await run(op({ type: 'cancel', bookingId: 'MS-FFF6660006' }));
  });
}

export async function createPackage(store: ClubStore, version: number, edit: Omit<PackageEdit, 'id'>, id: string): Promise<DeskResult> {
  return commitAdmin(store, version, state => {
    if (!/^package-[a-f0-9-]{36}$/.test(id) || state.packages.some(pkg => pkg.id === id)) {
      throw new StoreError('This package could not be created. Refresh and try again.', 409);
    }
    const no = Math.max(0, ...state.packages.map(pkg => Number(pkg.no) || 0)) + 1;
    const draft = { ...blankPackage(String(no).padStart(2, '0')), id };
    return {
      packages: patchPackage([...state.packages, draft], { ...edit, id }),
      custom: state.custom,
      coverPhoto: edit.coverPhoto === undefined ? undefined : { packageId: id, jpeg: edit.coverPhoto },
    };
  });
}

export async function savePackageEdit(store: ClubStore, version: number, edit: PackageEdit): Promise<DeskResult> {
  return commitAdmin(store, version, (state) => ({
    packages: patchPackage(state.packages, edit),
    custom: state.custom,
    coverPhoto: edit.coverPhoto === undefined ? undefined : { packageId: edit.id, jpeg: edit.coverPhoto },
  }));
}

export async function saveCustomEdit(store: ClubStore, version: number, edit: CustomEdit): Promise<DeskResult> {
  return commitAdmin(store, version, (state) => ({
    packages: state.packages,
    custom: patchCustom(state.custom, edit),
  }));
}

export async function saveAvailabilityChanges(
  store: ClubStore,
  version: number,
  changes: AvailabilityRequest['changes'],
): Promise<DeskResult> {
  try {
    const saved = await store.setAvailability(version, { changes });
    return { ok: true, version: saved.version };
  } catch (error) {
    return fail(error);
  }
}

async function commitAdmin(
  store: ClubStore,
  version: number,
  change: (state: ClubState) => AdminRequest,
): Promise<DeskResult> {
  let loaded;
  try {
    loaded = await store.load();
  } catch (error) {
    return fail(error);
  }
  if (loaded.version !== version) return { ok: false, status: 409, message: DASHBOARD_CONFLICT };
  let patch: AdminRequest;
  try {
    patch = change(loaded.state);
  } catch (error) {
    return fail(error);
  }
  try {
    const saved = await store.updateAdmin(version, patch);
    return { ok: true, version: saved.version };
  } catch (error) {
    if (error instanceof StaleVersionError) return { ok: false, status: 409, message: DASHBOARD_CONFLICT };
    return fail(error);
  }
}

function fail(error: unknown): DeskResult {
  if (error instanceof StoreError) return { ok: false, status: error.status, message: error.message };
  throw error;
}

function money(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= 100000;
}

function copyHold(hold: DaySnapshot): DaySnapshot {
  return { closed: hold.closed, packages: [...hold.packages], items: [...hold.items] };
}

function shiftDate(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export { daySnapshot };
