'use server';

import { revalidatePath } from 'next/cache';
import { requireOperationsStaff } from '../../../lib/operations/access';
import type { Operation } from '../../../lib/operations/commands';
import { readOperation } from '../../../lib/operations/form';
import { StoreError } from '../../../lib/infrastructure/store/types';
import type { DeskFormState } from './actions';

export async function runOperation(_state: DeskFormState, form: FormData): Promise<DeskFormState> {
  const { store, actor } = await requireOperationsStaff();
  try {
    const command = readOperation(form);
    enforceWritePermission(command);
    await store.operate(command, actor);
    revalidatePath('/staff', 'layout');
    return { ok: true, message: 'Saved.' };
  } catch (error) {
    if (error instanceof StoreError) return { ok: false, status: error.status, message: error.message };
    console.error('Mini Splash staff operation failed', error instanceof Error ? error.name : 'Unknown error');
    return { ok: false, status: 400, message: 'The action could not be saved. Review the form and try again.' };
  }
}

function enforceWritePermission(command: Operation) {
  const payments = command.type === 'entry' || command.type === 'invoice';
  const disabled = payments ? process.env.STAFF_PAYMENTS_DISABLED : process.env.STAFF_STOCK_DISABLED;
  if (disabled === 'true') throw new StoreError('Your staff account does not have permission for this action.', 403);
}
