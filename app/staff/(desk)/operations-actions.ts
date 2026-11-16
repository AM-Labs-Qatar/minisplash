'use server';

import { createHash } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { inventoryImagePath } from '../../../lib/operations/evidence';
import { requireOperationsStaff } from '../../../lib/operations/access';
import type { Operation } from '../../../lib/operations/commands';
import { readOperation } from '../../../lib/operations/form';
import { refundCardPayment } from '../../../lib/payments/settle';
import { StoreError } from '../../../lib/infrastructure/store/types';
import type { DeskFormState } from './actions';

export async function runOperation(_state: DeskFormState, form: FormData): Promise<DeskFormState> {
  const { store, actor } = await requireOperationsStaff();
  let savedDetails = false;
  try {
    const command = readOperation(form);
    enforceWritePermission(command);
    let photo: string | undefined;
    if (command.type === 'onsite' || command.type === 'remark' || command.type === 'stock-details') {
      const raw = form.get('photo');
      if (raw) {
        if (typeof raw !== 'string' || raw.length > 340_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) {
          throw new StoreError('Choose a JPG, PNG or WebP photo up to 250 KB after resizing.', 400);
        }
        const bytes = Buffer.from(raw, 'base64');
        if (bytes.length < 4 || bytes[0] !== 255 || bytes[1] !== 216 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217) {
          throw new StoreError('Choose a valid photo.', 400);
        }
        photo = raw;
        command.photoHash = createHash('sha256').update(photo).digest('hex');
        if (command.type === 'stock-details') command.item.imageUrl = inventoryImagePath(command.id);
      }
    }
    const expectedRaw = String(form.get('expectedVersion') ?? '').trim();
    const expectedVersion = expectedRaw ? Number(expectedRaw) : undefined;
    if (command.type === 'entry' && command.entry.type === 'refund' && command.entry.paymentId) {
      const snapshot = await store.load();
      const invoice = snapshot.state.operations?.invoices.filter((row) => row.bookingId === command.bookingId).at(-1);
      const payment = invoice?.entries.find((row) => row.id === command.entry.paymentId && row.type === 'payment');
      if (payment?.method === 'Card online') {
        const result = await refundCardPayment(store, {
          bookingId: command.bookingId,
          paymentId: payment.id,
          amount: command.entry.amount,
          reason: command.entry.reference,
        });
        if (!result.ok) return { ok: false, status: 409, message: result.message };
        revalidatePath('/staff', 'layout');
        return { ok: true, message: 'Card refund sent and recorded.' };
      }
    }
    await store.operate(command, actor, Date.now(), Number.isSafeInteger(expectedVersion) ? expectedVersion : undefined, photo);
    revalidatePath('/staff', 'layout');
    if ('bookingId' in command && command.bookingId) revalidatePath(`/staff/bookings/${command.bookingId}`);
    savedDetails = command.type === 'stock-details';
  } catch (error) {
    if (error instanceof StoreError) return { ok: false, status: error.status, message: error.message };
    console.error('Mini Splash staff operation failed', error instanceof Error ? error.name : 'Unknown error');
    return { ok: false, status: 400, message: 'The action could not be saved. Review the form and try again.' };
  }
  if (savedDetails) redirect('/staff/inventory#stock-items');
  return { ok: true, message: 'Saved.' };
}

function enforceWritePermission(command: Operation) {
  if (command.type === 'stock' || command.type === 'movement') {
    throw new StoreError('Update the on-hand quantity from the inventory list.', 403);
  }
  const payments = command.type === 'entry' || command.type === 'invoice';
  const inventory = command.type === 'condition' || command.type === 'import-workbook' || command.type === 'stock-details' || command.type === 'count' || command.type === 'resolve';
  if (payments && process.env.STAFF_PAYMENTS_DISABLED === 'true') {
    throw new StoreError('Your staff account does not have permission for this action.', 403);
  }
  if (inventory && process.env.STAFF_STOCK_DISABLED === 'true') {
    throw new StoreError('Your staff account does not have permission for this action.', 403);
  }
}
