import { customerImage, originalProductImage } from '../../domain/product-images';
import type { BookingCrew, StaffIdentity, StaffUser } from '../../staff/roles';
import type { BookingRemark, BookingVisit } from '../../operations/evidence';
import { ADDONS, GAMES } from '../../domain/catalog';
import { customerStock } from '../../operations/customer-stock';
import type { Operation } from '../../operations/commands';
import { toPublicWarehouse, type PublicWarehouse } from '../../operations/booking-stock';
import type { Operations, Quantity, Schedule, Source } from '../../operations/model';
import type { AppState, DeliveryQuote, QuoteLine, StoredBooking } from '../../domain/booking';

export type ClubBooking = StoredBooking & {
  packageName?: string;
  quote?: number;
  payment?: string;
  lines?: QuoteLine[];
  chosen?: string[];
  name?: string;
  tel?: string;
  email?: string;
  location?: string;
  notes?: string;
  policyAcceptance?:{version:string;acceptedAt:string;name:string}|null;
  address?:{building:string;zone:string;street:string};
  delivery?: DeliveryQuote | null;
  pin?: { lat: number; lng: number } | null;
  confirmToken?: string;
  eventTime?: string;
  createdAt?: string;
  schedule?: Schedule;
  crew?: BookingCrew;
  visit?: BookingVisit;
  remarks?: BookingRemark[];
  insuranceRefund?: { status: 'refunded' | 'not-refunded' | 'approved'; amount?: number; actor: string; at: string };
  inventorySources?: Source[];
  inventoryOverride?: Quantity[];
};

export type ClubState = Omit<AppState, 'bookings'> & {
  bookings: ClubBooking[];
  operations?: Operations;
  summer2026Catalog?: true | 2;
  staffUsers?: StaffUser[];
};

export type PublicBooking = {
  date: string;
  items?: string[];
  stockTracked?: boolean;
};

export type PublicClubState = Omit<ClubState, 'bookings' | 'operations' | 'summer2026Catalog' | 'staffUsers'> & {
  bookings: PublicBooking[];
  itemImages?: Record<string, string>;
  warehouse?: PublicWarehouse;
};

export type ClubSnapshot = {
  state: ClubState;
  version: number;
};

export type BookingRequest = {
  id: string;
  packageId: string;
  date: string;
  draft: Record<string, string[]>;
  total: number;
};

export type BookingReceipt = {
  id: string;
  packageName: string;
  date: string;
  quote: number;
  payment: string;
  confirmed?: boolean;
};

export type BookedClub = ClubSnapshot & {
  receipt: BookingReceipt;
  confirm: string;
};

export type DaySnapshot = {
  closed: boolean;
  packages: string[];
  items: string[];
};

export type AvailabilityRequest = {
  changes: Array<{
    date: string;
    before: DaySnapshot;
    after: DaySnapshot;
  }>;
};

export type AdminRequest = {
  packages: ClubState['packages'];
  custom: ClubState['custom'];
  coverPhoto?: { packageId: string; jpeg: string | null };
};

export type StaffSessionRow = {
  expiresAt: number;
  secretTag: string;
};

export type LoginFailureRow = {
  failures: number;
  windowStarted: number;
};

export type PaymentAttemptStatus = 'started' | 'processing' | 'failed' | 'paid';

export type PaymentAttemptRecord = {
  bookingId: string;
  provider: 'demo' | 'sadad';
  amountFils: number;
  status: PaymentAttemptStatus;
  createdAt: number;
  updatedAt: number;
};

export type PaymentEventRecord = {
  eventKey: string;
  bookingId: string;
  channel: 'callback' | 'webhook' | 'demo';
  outcome: string;
  amountFils: number | null;
  reference: string;
  flag: 'amount_mismatch' | 'manual_refund' | null;
  createdAt: number;
};

export type PaymentSettlementInput =
  | { channel: 'demo'; book: { expectedVersion: number; input: BookingRequest }; now: number }
  | {
      channel: 'callback' | 'webhook';
      bookingId: string;
      eventKey: string;
      reference: string;
      outcome: 'paid' | 'failed';
      attempt: PaymentAttemptStatus;
      amountFils: number | null;
      now: number;
    };

export type PaymentSettlementResult =
  | {
      ok: true;
      version: number;
      confirm: string;
      receipt: BookingReceipt;
      settled: boolean;
      duplicate: boolean;
      flagged: 'amount_mismatch' | 'manual_refund' | null;
    }
  | { ok: false; status: number; message: string };

export type ClubStore = {
  load(): Promise<ClubSnapshot>;
  save(expectedVersion: number, state: ClubState): Promise<ClubSnapshot>;
  book(expectedVersion: number, input: BookingRequest): Promise<BookedClub>;
  settlePayment(input: PaymentSettlementInput): Promise<PaymentSettlementResult>;
  ensurePaymentAttempt(input: { bookingId: string; provider: 'demo' | 'sadad'; amountFils: number; now: number }): Promise<void>;
  listPaymentAttempts(): Promise<PaymentAttemptRecord[]>;
  listPaymentEvents(bookingId?: string): Promise<PaymentEventRecord[]>;
  setAvailability(expectedVersion: number, input: AvailabilityRequest): Promise<ClubSnapshot>;
  operate(command: Operation, actor: string, now?: number, expectedVersion?: number, photo?: string | string[], principal?: StaffIdentity): Promise<ClubSnapshot>;
  getInventoryPhoto(id: string): Promise<string | null>;
  getBookingPhoto(bookingId: string, id: string): Promise<string | null>;
  putStaffSession(tokenHash: string, expiresAt: number, secretTag: string, now: number): Promise<void>;
  readStaffSession(tokenHash: string): Promise<StaffSessionRow | null>;
  deleteStaffSession(tokenHash: string): Promise<void>;
  bumpLoginFailure(subject: string, now: number, windowMs: number): Promise<LoginFailureRow>;
  readLoginFailure(subject: string): Promise<LoginFailureRow | null>;
  clearLoginFailure(subject: string): Promise<void>;
  updateAdmin(expectedVersion: number, input: AdminRequest): Promise<ClubSnapshot>;
  close(): void;
};

export class StoreError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'StoreError';
    this.status = status;
  }
}

export class StaleVersionError extends StoreError {
  constructor() {
    super('The calendar changed. Try again.', 409);
    this.name = 'StaleVersionError';
  }
}

export function publicState(state: ClubState): PublicClubState {
  const stock = state.operations?.stock ?? [];
  const bySku = new Map(stock.map(item => [item.sku, item]));
  const publicNames = new Set([
    ...state.packages.filter(pkg => !pkg.hidden).flatMap(pkg => [
      ...pkg.fixed, ...pkg.groups.flatMap(group => group.options), ...(pkg.coverItem ? [pkg.coverItem] : []),
    ]),
    ...[...state.custom.basics, ...state.custom.features, ...state.custom.seating, ...ADDONS].map(item => item.name),
    ...GAMES,
  ]);
  const byName = new Map(stock.map(item => [item.name, item]));
  const images = new Map<string, string>();
  for (const name of publicNames) {
    const mapped = state.operations?.recipes[`item:${name}`]?.map(part => bySku.get(part.sku)) ?? [];
    const primary = mapped.find(item => item?.name === name) ?? byName.get(name) ?? mapped[0];
    const image = primary?.name === name ? customerImage(primary) : primary?.imageUrl || originalProductImage(name);
    if (image && (primary?.imageUrl || name === "Castle Bounce")) images.set(name, image);
  }
  return {
    ...(images.size ? { itemImages: Object.fromEntries(images) } : {}),
    packages: state.packages,
    custom: state.custom,
    blocks: state.blocks,
    daily: state.daily,
    stockBlocks: customerStock(state),
    bookings: state.bookings
      .filter((booking) => booking.status !== 'Cancelled')
      .map((booking) => ({
        date: booking.date,
        items: booking.items,
        stockTracked: booking.stockTracked,
      })),
    warehouse: toPublicWarehouse(state.operations, state.bookings),
  };
}

export function parseClubState(value: unknown): ClubState {
  if (!isRecord(value)) throw new StoreError('Stored club state is unreadable.', 500);
  if (!Array.isArray(value.packages) || !isRecord(value.custom) || !Array.isArray(value.bookings) || !Array.isArray(value.blocks) || !isRecord(value.daily)) {
    throw new StoreError('Stored club state is unreadable.', 500);
  }
  return value as ClubState;
}

export function assertVersion(version: number): void {
  if (!Number.isInteger(version) || version < 1) throw new StoreError('Invalid club version.', 400);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
