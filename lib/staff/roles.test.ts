import { createHash, randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loginStaff, staffSessionIdentity } from '../infrastructure/auth/staff';
import { createTursoStore } from '../infrastructure/store/turso-store';
import { publicState, type ClubStore } from '../infrastructure/store/types';
import { emptyOperations } from '../operations/model';
import type { Operation } from '../operations/commands';
import { readOperation } from '../operations/form';
import { editStaffAccount, hashStaffPassword } from './accounts';
import { assignedTo, assertBookingAccess, canOperate, type StaffIdentity } from './roles';
import { testPassword } from '../testing/credentials';

const PASSWORD = testPassword();
const REPLACEMENT = testPassword();

const manager: StaffIdentity = { id: 'legacy-management', name: 'Management', username: 'owner', role: 'management' };
const bookingId = 'MS-AAAA000001';
const jpeg = '/9j/2Q==';
const photoHash = createHash('sha256').update(jpeg).digest('hex');
type Mutation<T = Operation> = T extends Operation ? Omit<T, 'id'> : never;

async function fixture(run: (store: ClubStore, supervisor: StaffIdentity, setup: StaffIdentity, url: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'minisplash-roles-'));
  const url = `file:${join(dir, 'staff.db')}`;
  const store = createTursoStore({ TURSO_DATABASE_URL: url });
  try {
    const loaded = await store.load();
    const passwordHash = await hashStaffPassword(PASSWORD);
    let state = editStaffAccount(loaded.state, { name: 'Supervisor', username: 'supervisor', role: 'event-supervisor', enabled: true, passwordHash }, manager);
    state = editStaffAccount(state, { name: 'Setup', username: 'setup', role: 'setup-team', enabled: true, passwordHash }, manager);
    state.bookings = [
      { id: bookingId, date: '2027-01-20', packageId: 'mini', status: 'Confirmed', items: [], schedule: { delivery: '2027-01-20T11:00:00Z', eventTime: '2027-01-20T12:00:00Z', collection: '2027-01-20T16:00:00Z' } },
      { id: 'MS-BBBB000002', date: '2027-01-21', packageId: 'mini', status: 'Requested', items: [] },
    ];
    state.operations = emptyOperations();
    state.operations.stock = [{ sku: 'SLIDE', name: 'Slide', kind: 'equipment', low: 0, quantity: 2 }];
    state.operations.reservations = [{ bookingId, from: Date.parse('2027-01-20T10:00:00Z'), until: Date.parse('2027-01-20T17:00:00Z'), phase: 'reserved', turnaround: 0, items: [{ sku: 'SLIDE', quantity: 1 }] }];
    await store.save(loaded.version, state);
    const [supervisor, setup] = state.staffUsers!;
    await store.operate({ id: randomUUID(), type: 'assign-crew', bookingId, supervisors: [supervisor!.id], setup: [setup!.id] }, manager.name, Date.now(), undefined, undefined, manager);
    await run(store, supervisor!, setup!, url);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

function operate(store: ClubStore, principal: StaffIdentity, command: Mutation, photo?: string) {
  return store.operate({ ...command, id: randomUUID() } as Operation, principal.name, Date.now(), undefined, photo, principal);
}

describe('individual staff access', () => {
  it('persists accounts and assignments, authenticates each user and keeps credentials private', () => fixture(async (store, supervisor, setup, url) => {
    const reopened = createTursoStore({ TURSO_DATABASE_URL: url });
    try {
      const { state } = await reopened.load();
      expect(state.bookings[0]!.crew).toEqual({ supervisors: [supervisor.id], setup: [setup.id] });
      const signedIn = await loginStaff(' SUPERVISOR ', PASSWORD, {}, reopened);
      expect(signedIn.ok).toBe(true);
      if (!signedIn.ok) throw new Error('Login failed');
      expect(await staffSessionIdentity(signedIn.token, {}, reopened)).toMatchObject({ id: supervisor.id, role: 'event-supervisor' });
      expect(await loginStaff('setup', testPassword(), {}, reopened)).toEqual({ ok: false, status: 401 });
      const publicView = JSON.stringify(publicState(state));
      expect(publicView).not.toContain('scrypt:');
      expect(publicView).not.toContain('staffUsers');
      expect(publicView).not.toContain(supervisor.id);
      expect(state.bookings.filter(booking => assignedTo(booking, supervisor))).toHaveLength(1);
      expect(() => assertBookingAccess(supervisor, state.bookings[1])).toThrow('not found');
      expect(() => assertBookingAccess(setup, undefined)).toThrow('not found');
    } finally { reopened.close(); }
  }));

  it('saves multiple selected staff in each booking role', () => fixture(async (store, supervisor, setup) => {
    const { state, version } = await store.load();
    const passwordHash = state.staffUsers![0]!.passwordHash;
    let updated = editStaffAccount(state, { name: 'Second supervisor', username: 'supervisor2', role: 'event-supervisor', enabled: true, passwordHash }, manager);
    updated = editStaffAccount(updated, { name: 'Second setup member', username: 'setup2', role: 'setup-team', enabled: true, passwordHash }, manager);
    await store.save(version, updated);

    const secondSupervisor = updated.staffUsers!.find(user => user.username === 'supervisor2')!;
    const secondSetup = updated.staffUsers!.find(user => user.username === 'setup2')!;
    const form = new FormData();
    form.set('operation', 'assign-crew');
    form.set('operationId', randomUUID());
    form.set('bookingId', bookingId);
    for (const user of [supervisor, secondSupervisor]) form.append('supervisor', user.id);
    for (const user of [setup, secondSetup]) form.append('setupMember', user.id);
    await store.operate(readOperation(form), manager.name, Date.now(), undefined, undefined, manager);

    const booking = (await store.load()).state.bookings[0]!;
    expect(booking.crew).toEqual({ supervisors: [supervisor.id, secondSupervisor.id], setup: [setup.id, secondSetup.id] });
    expect(assignedTo(booking, secondSupervisor)).toBe(true);
    expect(assignedTo(booking, secondSetup)).toBe(true);
  }));

  it('revokes sessions after password resets, role changes and disabling accounts', () => fixture(async (store, supervisor) => {
    let password = PASSWORD;
    for (const change of [{ passwordHash: await hashStaffPassword(REPLACEMENT) }, { role: 'setup-team' }, { enabled: false }]) {
      const before = await store.load();
      const user = before.state.staffUsers!.find(row => row.id === supervisor.id)!;
      const login = await loginStaff(user.username, password, {}, store);
      expect(login.ok).toBe(true);
      if (!login.ok) throw new Error('Login failed');
      const next = editStaffAccount(before.state, { ...user, ...change }, manager);
      await store.save(before.version, next);
      expect(await staffSessionIdentity(login.token, {}, store)).toBeNull();
      if ('passwordHash' in change) password = REPLACEMENT;
    }
    expect(await loginStaff('supervisor', REPLACEMENT, {}, store)).toEqual({ ok: false, status: 401 });
  }));

  it('enforces role permissions on the server and rejects stale accounts and removed assignments', () => fixture(async (store, supervisor, setup) => {
    const commands: Mutation[] = [
      { type: 'assign-crew', bookingId, supervisors: [], setup: [] },
      { type: 'cancel', bookingId }, { type: 'complete', bookingId },
      { type: 'invoice', bookingId, due: '2027-01-20' },
    ];
    for (const staff of [supervisor, setup]) {
      for (const command of commands) await expect(operate(store, staff, command)).rejects.toThrow('role cannot');
      await expect(operate(store, staff, { type: 'remark', bookingId: 'MS-BBBB000002', text: 'Private' })).rejects.toThrow('role cannot');
    }
    await expect(operate(store, supervisor, { type: 'count', sku: 'SLIDE', quantity: 2, expected: 2 })).rejects.toThrow('role cannot');
    await expect(operate(store, setup, {
      type: 'stock-details', originalSku: 'SLIDE',
      item: { sku: 'SLIDE', name: 'Slide', kind: 'equipment', low: 0, imageUrl: '' },
    })).rejects.toThrow('role cannot');
    await operate(store, setup, { type: 'count', sku: 'SLIDE', quantity: 2, expected: 2 });
    const { state } = await store.load();
    expect(canOperate(setup, { id: randomUUID(), type: 'onsite', bookingId, step: 'party-start' }, state)).toBe(false);
    expect(canOperate(supervisor, { id: randomUUID(), type: 'fulfil', bookingId, phase: 'delivered' }, state)).toBe(false);
    await operate(store, manager, { type: 'assign-crew', bookingId, supervisors: [], setup: [setup.id] });
    await expect(operate(store, supervisor, { type: 'remark', bookingId, text: 'No longer assigned' })).rejects.toThrow('role cannot');
    const loaded = await store.load();
    const user = loaded.state.staffUsers!.find(row => row.id === setup.id)!;
    await store.save(loaded.version, editStaffAccount(loaded.state, { ...user, enabled: false }, manager));
    await expect(operate(store, setup, { type: 'remark', bookingId, text: 'Disabled' })).rejects.toThrow('account changed');
  }));

  it('completes the setup, supervisor and collection handoffs with photos and remarks', () => fixture(async (store, supervisor, setup) => {
    await expect(operate(store, setup, { type: 'fulfil', bookingId, phase: 'packed', packedSkus: [] })).rejects.toThrow('every reserved item');
    await operate(store, setup, { type: 'fulfil', bookingId, phase: 'packed', packedSkus: ['SLIDE'] });
    await operate(store, setup, { type: 'fulfil', bookingId, phase: 'delivered' });
    await expect(operate(store, supervisor, { type: 'onsite', bookingId, step: 'party-start', photoHash }, jpeg)).rejects.toThrow('preceding');
    await expect(operate(store, setup, { type: 'onsite', bookingId, step: 'setup' })).rejects.toThrow('Attach at least one photo to record setup');
    await operate(store, setup, { type: 'onsite', bookingId, step: 'setup', photoHash }, jpeg);
    await expect(operate(store, supervisor, { type: 'onsite', bookingId, step: 'party-start' })).rejects.toThrow('photo');
    await operate(store, supervisor, { type: 'onsite', bookingId, step: 'party-start', photoHash }, jpeg);
    await expect(operate(store, setup, { type: 'fulfil', bookingId, phase: 'collected' })).rejects.toThrow('event end');
    const photoForm = new FormData();
    photoForm.set('operationId', randomUUID());
    photoForm.set('operation', 'onsite');
    photoForm.set('bookingId', bookingId);
    photoForm.set('step', 'party-end');
    photoForm.set('photoRemarkSku', 'SLIDE');
    photoForm.set('photoRemark', 'Tear at the seam');
    const end = readOperation(photoForm);
    if (end.type !== 'onsite') throw new Error('Expected an onsite step');
    await store.operate({ ...end, photoHash }, supervisor.name, Date.now(), undefined, jpeg, supervisor);
    for (const staff of [setup, supervisor]) await operate(store, staff, { type: 'remark', bookingId, text: `${staff.name} item report`, photoHash }, jpeg);
    await expect(operate(store, setup, { type: 'fulfil', bookingId, phase: 'collected', collectedSkus: [] })).rejects.toThrow('Check off every equipment');
    await operate(store, setup, { type: 'fulfil', bookingId, phase: 'collected', collectedSkus: ['SLIDE'] });
    const inspection = new FormData();
    inspection.set('operationId', randomUUID());
    inspection.set('operation', 'return');
    inspection.set('bookingId', bookingId);
    inspection.set('sku', 'SLIDE');
    inspection.set('good-SLIDE', '0');
    inspection.set('damaged-SLIDE', '1');
    inspection.set('missing-SLIDE', '0');
    await store.operate(readOperation(inspection), setup.name, Date.now(), undefined, undefined, setup);
    const refund = { type: 'insurance-refund', bookingId, status: 'refunded' } as const;
    await expect(operate(store, setup, refund)).rejects.toThrow('role cannot');
    await expect(operate(store, supervisor, refund)).rejects.toThrow('role cannot');
    await operate(store, manager, refund);
    const { state } = await store.load();
    expect(state.bookings[0]!.visit?.['party-end']).toMatchObject({ photo: true, remark: 'Slide · Tear at the seam' });
    expect(state.bookings[0]!.insuranceRefund).toMatchObject({ status: 'refunded', actor: manager.name });
    expect(state.operations!.exceptions).toEqual([expect.objectContaining({ sku: 'SLIDE', kind: 'damaged', quantity: 1 })]);
    expect(state.bookings[0]!.remarks).toHaveLength(2);
    expect(state.operations!.reservations[0]!.phase).toBe('returned');
  }));

  it('validates staff accounts and prevents unauthorized account administration', () => fixture(async (store, supervisor) => {
    const { state } = await store.load();
    const user = state.staffUsers![0]!;
    expect(() => editStaffAccount(state, { ...user, username: 'other' }, supervisor)).toThrow('Management');
    expect(() => editStaffAccount(state, { ...user, username: 'setup' }, manager)).toThrow('already in use');
    expect(() => editStaffAccount(state, { ...user, role: 'owner' }, manager)).toThrow('valid role');
    expect(() => editStaffAccount(state, { ...user, username: 'owner' }, manager, 'owner')).toThrow('already in use');
    expect(() => editStaffAccount(state, { ...user }, { ...supervisor, role: 'management' })).toThrow('account changed');
    await expect(hashStaffPassword('short')).rejects.toThrow('6');
    await expect(hashStaffPassword(testPassword().slice(0, 6))).resolves.toMatch(/^scrypt:/);
    await expect(operate(store, manager, { type: 'assign-crew', bookingId, supervisors: [state.staffUsers![1]!.id], setup: [] })).rejects.toThrow('matching role');
  }));
});
