'use server';

import { revalidatePath } from 'next/cache';
import { requireManagement } from '../../../../lib/operations/access';
import { editStaffAccount, hashStaffPassword } from '../../../../lib/staff/accounts';
import { StoreError } from '../../../../lib/infrastructure/store/types';
import type { DeskFormState } from '../actions';

export async function saveStaffAccount(_previous: DeskFormState, form: FormData): Promise<DeskFormState> {
  const { store, principal } = await requireManagement();
  try {
    const password = String(form.get('password') ?? '');
    const passwordHash = password ? await hashStaffPassword(password) : undefined;
    const snapshot = await store.load();
    const version = Number(form.get('version'));
    if (version !== snapshot.version) throw new StoreError('The team changed. Refresh this page and try again.', 409);
    const next = editStaffAccount(snapshot.state, {
      id: String(form.get('id') ?? '') || undefined,
      name: String(form.get('name') ?? ''), username: String(form.get('username') ?? ''),
      role: String(form.get('role') ?? ''), enabled: form.get('enabled') === 'on', passwordHash,
    }, principal, process.env.STAFF_USERNAME);
    await store.save(version, next);
    revalidatePath('/staff', 'layout');
    return { ok: true, message: 'Staff account saved. Access changes take effect immediately.' };
  } catch (error) {
    if (error instanceof StoreError) return { ok: false, status: error.status, message: error.message };
    return { ok: false, status: 400, message: 'Could not save this account. Try again.' };
  }
}
