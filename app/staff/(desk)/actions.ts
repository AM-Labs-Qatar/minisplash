'use server';

import { randomUUID } from 'node:crypto';
import { CUSTOM_GROUPS } from '../../../lib/domain/catalog';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireManagement } from '../../../lib/operations/access';
import {
  createPackage,
  ensureDemoRequest,
  saveAvailabilityChanges,
  saveCustomEdit,
  savePackageEdit,
  type DeskResult,
  type PackageEdit,
} from '../../../lib/staff/desk';
import { sharedClubStore } from '../../../lib/infrastructure/store/load-public';
import type { AvailabilityRequest, ClubSnapshot, DaySnapshot, PaymentAttemptRecord } from '../../../lib/infrastructure/store/types';

export type DeskFormState = { ok: true; message: string } | { ok: false; status: number; message: string } | null;

async function requireStaff(): Promise<void> { await requireManagement(); }

export async function loadPaymentAttempts(): Promise<PaymentAttemptRecord[]> {
  await requireStaff();
  return sharedClubStore().listPaymentAttempts();
}

export async function loadStaffDesk(): Promise<ClubSnapshot> {
  await requireStaff();
  const store = sharedClubStore();
  if (!process.env.TURSO_DATABASE_URL?.trim()) await ensureDemoRequest(store);
  const snapshot = await store.load();
  const { staffUsers: _privateAccounts, ...state } = snapshot.state;
  return { ...snapshot, state };
}

export async function savePackageAction(_previous: DeskFormState, form: FormData): Promise<DeskFormState> {
  await requireStaff();
  const version = readVersion(form);
  const id = String(form.get('id') ?? '');
  const creating = form.get('creating') === 'yes';
  const insurance = readMoney(form, 'insurance');
  if (version == null || (!id && !creating) || insurance == null) return { ok: false, status: 400, message: 'Invalid dashboard update.' };
  const priceField = form.get('price');
  const price = typeof priceField === 'string' && priceField !== '' ? readMoney(form, 'price') : null;
  if (typeof priceField === 'string' && priceField !== '' && price == null) {
    return { ok: false, status: 400, message: 'Invalid dashboard update.' };
  }
  const offerField = form.get('offerPrice');
  const offerPrice = offerField === null ? undefined : offerField === '' ? null : readMoney(form, 'offerPrice');
  if (offerField && offerPrice === null) return { ok: false, status: 400, message: 'Enter a valid offer price.' };
  const groups: Record<string, string[]> = {};
  for (const [key, value] of form.entries()) {
    if (key.startsWith('group-') && typeof value === 'string') groups[key.slice('group-'.length)] = lines(value);
  }
  const choiceGroups = form.has('choiceGroups') ? form.getAll('choiceGroupId').map(String).map(key => ({
    id: key,
    name: String(form.get(`choiceName-${key}`) ?? ''),
    min: readMoney(form, `choiceMin-${key}`) ?? -1,
    max: readMoney(form, `choiceMax-${key}`) ?? -1,
    options: groups[key] ?? [],
    item: '',
  })) : undefined;
  const coverPhoto = form.get('photo');
  const edit: PackageEdit = {
      id,
      name: String(form.get('name') ?? ''),
      description: String(form.get('description') ?? ''),
      insurance,
      hidden: form.get('hidden') === 'on',
      price,
      offerPrice,
      fixed: form.has('fixed') ? lines(String(form.get('fixed') ?? '')) : [],
      groups,
      choiceGroups,
      recommendedAddons: form.getAll('recommendedAddons').map(String),
      age: String(form.get('age') ?? ''),
      highlight: String(form.get('highlight') ?? ''),
      benefits: form.has('benefitsEditor') ? form.getAll('benefits').map(String) : undefined,
      coverItem: String(form.get('coverItem') ?? ''),
      coverPhoto: typeof coverPhoto === 'string' && coverPhoto ? coverPhoto : form.has('replaceCover') ? null : undefined,
  };
  const store = sharedClubStore();
  if (creating) {
    const newId = 'package-' + randomUUID();
    const result = await createPackage(store, version, edit, newId);
    if (!result.ok) return result;
    finish(result, 'Package created.');
    redirect(`/staff/packages?mapping=package:${newId}`);
  }
  return finish(await savePackageEdit(store, version, edit), 'Package saved.');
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
  const namesFor = (id: string) => form.getAll(`menu-${id}`).map(String);
  const itemsFor = (id: string, prices: number[]) => namesFor(id).map((name, index) => ({ name, price: prices[index] ?? -1 }));
  const menu = form.has('customMenu') ? {
    basics: itemsFor('basics', basics),
    features: itemsFor('features', features),
    seating: itemsFor('seating', seating),
    limits: Object.fromEntries(CUSTOM_GROUPS.map(({ id }) => [id, {
      min: readMoney(form, `min-${id}`) ?? -1,
      max: id === 'seating' ? Math.min(1, namesFor(id).length) : readMoney(form, `max-${id}`) ?? -1,
    }])),
  } : undefined;
  return finish(
    await saveCustomEdit(sharedClubStore(), version, { basics, features, seating, menu, service, inside, outside, games, chair }),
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
