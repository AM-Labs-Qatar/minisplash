import { StaleVersionError, StoreError, type BookedClub, type BookingReceipt, type BookingRequest, type ClubStore } from '../store/types';

export type CheckoutResult =
  | { ok: true; receipt: BookingReceipt }
  | { ok: false; status: number; message: string };

export async function checkoutBooking(store: ClubStore, raw: unknown): Promise<CheckoutResult> {
  if (!isBookingRequest(raw)) return { ok: false, status: 400, message: 'Invalid booking request.' };
  try {
    const booked = await writeBooking(store, raw);
    return { ok: true, receipt: booked.receipt };
  } catch (error) {
    if (error instanceof StoreError) return { ok: false, status: error.status, message: error.message };
    throw error;
  }
}

export async function readReceipt(store: ClubStore, id: string): Promise<BookingReceipt | null> {
  if (!/^MS-[A-F0-9]{10}$/.test(id)) return null;
  const snapshot = await store.load();
  const booking = snapshot.state.bookings.find((item) => item.id === id);
  if (!booking) return null;
  return {
    id: booking.id,
    packageName: booking.packageName ?? '',
    date: booking.date,
    quote: typeof booking.quote === 'number' ? booking.quote : 0,
    payment: 'Simulated',
  };
}

async function writeBooking(store: ClubStore, input: BookingRequest): Promise<BookedClub> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const snapshot = await store.load();
    try {
      return await store.book(snapshot.version, {
        id: input.id,
        packageId: input.packageId,
        date: input.date,
        draft: input.draft,
        total: input.total,
      });
    } catch (error) {
      if (error instanceof StaleVersionError && attempt === 0) continue;
      throw error;
    }
  }
  throw new StaleVersionError();
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isBookingRequest(value: unknown): value is BookingRequest {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== 'string' || typeof record.packageId !== 'string' || typeof record.date !== 'string') return false;
  if (typeof record.total !== 'number' || !Number.isFinite(record.total)) return false;
  if (typeof record.draft !== 'object' || record.draft === null || Array.isArray(record.draft)) return false;
  return Object.values(record.draft).every(isStringList);
}
