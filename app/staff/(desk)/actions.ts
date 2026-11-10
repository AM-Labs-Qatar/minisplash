'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { parseBookingId } from '../../../lib/domain/booking';
import { readStaffEnv, sessionIsValid, STAFF_SESSION_COOKIE } from '../../../lib/infrastructure/auth/staff';
import {
  BOOKING_STATUSES,
  ensureDemoRequest,
  saveAvailabilityChanges,
  saveBookingStatus,
  saveCustomEdit,
  savePackageEdit,
  type BookingStatus,
  type DeskResult,
} from '../../../lib/staff/desk';
import { sharedClubStore } from '../../../lib/infrastructure/store/load-public';
import type { AvailabilityRequest, ClubSnapshot, DaySnapshot } from '../../../lib/infrastructure/store/types';

export type DeskFormState = { ok: true; message: string } | { ok: false; status: number; message: string } | null;

async function requireStaff(): Promise<void> {
  const jar = await cookies();
  if (!(await sessionIsValid(jar.get(STAFF_SESSION_COOKIE)?.value, readStaffEnv(process.env), sharedClubStore()))) redirect('/staff/login');
}

export async function loadStaffDesk(): Promise<ClubSnapshot> {
  await requireStaff();
  const store = sharedClubStore();
  if (!process.env.TURSO_DATABASE_URL?.trim()) await ensureDemoRequest(store);
  return store.load();
}

export async function saveBookingStatusAction(_previous: DeskFormState, form: FormData): Promise<DeskFormState> {
  await requireStaff();
  const version = readVersion(form);
  const id = parseBookingId(String(form.get('id') ?? ''));
  const status = String(form.get('status') ?? '');
  if (version == null || !id || !isStatus(status)) return { ok: false, status: 400, message: 'Invalid booking status.' };
  return finish(await saveBookingStatus(sharedClubStore(), version, id, status), 'Booking status saved.');
}

export async function savePackageAction(_previous: DeskFormState, form: FormData): Promise<DeskFormState> {
  await requireStaff();
  const version = readVersion(form);
  const id = String(form.get('id') ?? '');
  const insurance = readMoney(form, 'insurance');
  if (version == null || !id || insurance == null) return { ok: false, status: 400, message: 'Invalid dashboard update.' };
  const priceField = form.get('price');
  const price = typeof priceField === 'string' && priceField !== '' ? readMoney(form, 'price') : null;
  if (typeof priceField === 'string' && priceField !== '' && price == null) {
    return { ok: false, status: 400, message: 'Invalid dashboard update.' };
  }
  const groups: Record<string, string[]> = {};
  for (const [key, value] of form.entries()) {
    if (key.startsWith('group-') && typeof value === 'string') groups[key.slice('group-'.length)] = lines(value);
  }
  return finish(
    await savePackageEdit(sharedClubStore(), version, {
      id,
      name: String(form.get('name') ?? ''),
      description: String(form.get('description') ?? ''),
      insurance,
      hidden: form.get('hidden') === 'on',
      price,
      fixed: form.has('fixed') ? lines(String(form.get('fixed') ?? '')) : [],
      groups,
      recommendedAddons:form.getAll('recommendedAddons').map(String),
    }),
    'Package saved.',
  );
}

export async function saveCustomAction(_previous: DeskFormState, form: FormData): Promise<DeskFormState> {
  await requireStaff();
  const version = readVersion(form);
  const basics = readList(form, 'basics');
  const features = readList(form, 'features');
  const seating = readList(form, 'seating');
  const service = readMoney(form, 'service');
  const inside = readMoney(form, 'inside');
  const outside = readMoney(form, 'outside');
  const games = readMoney(form, 'games');
  const chair = readMoney(form, 'chair');
  if (version == null || !basics || !features || !seating || service == null || inside == null || outside == null || games == null || chair == null) {
    return { ok: false, status: 400, message: 'Invalid dashboard update.' };
  }
  return finish(
    await saveCustomEdit(sharedClubStore(), version, { basics, features, seating, service, inside, outside, games, chair }),
    'Build-your-own prices saved.',
  );
}

export async function saveAvailabilityAction(_previous: DeskFormState, form: FormData): Promise<DeskFormState> {
  await requireStaff();
  const version = readVersion(form);
  const changes = readChanges(form.get('changes'));
  if (version == null || !changes) return { ok: false, status: 400, message: 'No valid availability changes.' };
  return finish(await saveAvailabilityChanges(sharedClubStore(), version, changes), 'Availability saved.');
}

function finish(result: DeskResult, message: string): DeskFormState {
  if (result.ok) revalidatePath('/staff', 'layout');
  return result.ok ? { ok: true, message } : result;
}

function isStatus(value: string): value is BookingStatus {
  return (BOOKING_STATUSES as readonly string[]).includes(value);
}

function readVersion(form: FormData): number | null {
  const raw = form.get('version');
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return null;
  const version = Number(raw);
  return version >= 1 ? version : null;
}

function readMoney(form: FormData, name: string): number | null {
  const raw = form.get(name);
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return null;
  const amount = Number(raw);
  return amount <= 100000 ? amount : null;
}

function readList(form: FormData, prefix: string): number[] | null {
  const amounts: number[] = [];
  for (let index = 0; ; index += 1) {
    const key = `${prefix}-${index}`;
    if (!form.has(key)) return amounts;
    const amount = readMoney(form, key);
    if (amount == null) return null;
    amounts.push(amount);
  }
}

function lines(value: string): string[] {
  return [...new Set(value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean))];
}

function readChanges(raw: FormDataEntryValue | null): AvailabilityRequest['changes'] | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 300000) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;
  const changes: AvailabilityRequest['changes'] = [];
  for (const entry of parsed) {
    if (!isRecord(entry) || typeof entry.date !== 'string' || !isHold(entry.before) || !isHold(entry.after)) return null;
    changes.push({ date: entry.date, before: entry.before, after: entry.after });
  }
  return changes;
}

function isHold(value: unknown): value is DaySnapshot {
  if (!isRecord(value) || typeof value.closed !== 'boolean') return false;
  return stringList(value.packages) && stringList(value.items);
}

function stringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
