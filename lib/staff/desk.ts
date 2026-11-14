import { availability, bookingQuote, today, type AppState } from '../domain/booking';
import { daySnapshot } from '../infrastructure/store/commands';
import {
  StaleVersionError,
  StoreError,
  type AvailabilityRequest,
  type ClubState,
  type ClubStore,
  type DaySnapshot,
} from '../infrastructure/store/types';
import { ADDONS, type CustomMenu, type PartyPackage } from '../domain/catalog';

export const BOOKING_STATUSES = ['Requested', 'Confirmed', 'Completed', 'Cancelled'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export const STAFF_DEMO_BOOKING_ID = 'MS-DEC0DECAFE';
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
  recommendedAddons?: string[];
};

export type CustomEdit = {
  basics: number[];
  features: number[];
  seating: number[];
  service: number;
  inside: number;
  outside: number;
  games: number;
  chair: number;
};

type AdminPatch = {
  packages: ClubState['packages'];
  custom: ClubState['custom'];
  statuses: Map<string, string>;
};

const DEMO_DRAFT: Record<string, string[]> = {
  name: ['Lama Nasser'],
  location: ['87'],
      house: ['8'], zone: ['54'], termsAccepted:['yes'], policyVersion:['minisplash-customer-policy-v1'],
  tel: ['+974 5555 0106'],
  email: ['lama@example.com'],
  area: ['West Bay'],
  pin: ['25.285447,51.531040'],
};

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

export function staffMoney(amount: number): string {
  return `${new Intl.NumberFormat('en-QA').format(amount)} QAR`;
}

export function holdState(state: ClubState): AppState {
  return {
    packages: state.packages,
    custom: state.custom,
    blocks: state.blocks,
    daily: state.daily,
    bookings: state.bookings.map(({ id, date, packageId, status, items }) => ({
      id,
      date,
      packageId,
      status,
      items,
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
  if(edit.recommendedAddons!==undefined){
    const allowed=new Set(ADDONS.map(item=>item.name));
    if(edit.recommendedAddons.some(name=>!allowed.has(name))) throw new StoreError('Choose listed add-ons.',400);
    next.recommendedAddons=[...new Set(edit.recommendedAddons)].slice(0,4);
  }
  for (const group of next.groups) {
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
    next.fixed = [...new Set(edit.fixed)];
  }
  return packages.map((pkg) => (pkg.id === edit.id ? next : pkg));
}

export function patchCustom(custom: CustomMenu, edit: CustomEdit): CustomMenu {
  const next = structuredClone(custom);
  for (const key of ['basics', 'features', 'seating'] as const) {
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
  const loaded = await store.load();
  if (loaded.state.bookings.length > 0) return;
  const pkg = loaded.state.packages.find((item) => item.id === 'mini');
  if (!pkg) return;
  const date = shiftDate(today(), 14);
  if (availability(loaded.state, date) !== 'Available') return;
  const quoted = bookingQuote(pkg, loaded.state, DEMO_DRAFT, date);
  if (quoted.errors.length) return;
  await store.book(loaded.version, {
    id: STAFF_DEMO_BOOKING_ID,
    packageId: 'mini',
    date,
    draft: DEMO_DRAFT,
    total: quoted.total,
  });
}

export async function saveBookingStatus(
  store: ClubStore,
  version: number,
  id: string,
  status: BookingStatus,
): Promise<DeskResult> {
  return commitAdmin(store, version, (state) => {
    if (!state.bookings.some((booking) => booking.id === id)) throw new StoreError('Invalid booking status.', 400);
    return { packages: state.packages, custom: state.custom, statuses: new Map([[id, status]]) };
  });
}

export async function savePackageEdit(store: ClubStore, version: number, edit: PackageEdit): Promise<DeskResult> {
  return commitAdmin(store, version, (state) => ({
    packages: patchPackage(state.packages, edit),
    custom: state.custom,
    statuses: new Map(),
  }));
}

export async function saveCustomEdit(store: ClubStore, version: number, edit: CustomEdit): Promise<DeskResult> {
  return commitAdmin(store, version, (state) => ({
    packages: state.packages,
    custom: patchCustom(state.custom, edit),
    statuses: new Map(),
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
  change: (state: ClubState) => AdminPatch,
): Promise<DeskResult> {
  let loaded;
  try {
    loaded = await store.load();
  } catch (error) {
    return fail(error);
  }
  if (loaded.version !== version) return { ok: false, status: 409, message: DASHBOARD_CONFLICT };
  let patch: AdminPatch;
  try {
    patch = change(loaded.state);
  } catch (error) {
    return fail(error);
  }
  try {
    const saved = await store.updateAdmin(version, {
      packages: patch.packages,
      custom: patch.custom,
      bookings: loaded.state.bookings.map((booking) => ({
        id: booking.id,
        status: patch.statuses.get(booking.id) ?? booking.status,
      })),
    });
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
