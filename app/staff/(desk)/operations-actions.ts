'use server';

import { createHash } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { inventoryImagePath } from '../../../lib/operations/evidence';
import { assertOperationAccess } from '../../../lib/staff/roles';
import { requireOperationsStaff } from '../../../lib/operations/access';
import type { Operation } from '../../../lib/operations/commands';
import { readOperation } from '../../../lib/operations/form';
import { validateSchedule } from '../../../lib/operations/fulfillment';
import { SADAD_REFUND_INSTRUCTION } from '../../../lib/payments/refund-mark';
import { refundCardPayment } from '../../../lib/payments/settle';
import { StoreError } from '../../../lib/infrastructure/store/types';
import type { DeskFormState } from './actions';

export async function runOperation(_state: DeskFormState, form: FormData): Promise<DeskFormState> {
  const { store, actor, principal } = await requireOperationsStaff();
  let savedDetails = false;
  try {
    const command = readOperation(form);
    assertOperationAccess(principal, command, (await store.load()).state);
    enforceWritePermission(command);
    if (command.type === 'schedule') validateSchedule(command.schedule);
    let photo: string | string[] | undefined;
    if (command.type === 'onsite' || command.type === 'remark' || command.type === 'stock-details') {
      const customerPhotos = form.getAll('photo').filter(Boolean);
      const inventoryPhotos = command.type === 'stock-details' ? form.getAll('inventoryPhoto').filter(Boolean) : [];
      if (command.type === 'stock-details' && customerPhotos.length && principal.role !== 'management') {
        throw new StoreError('Only management can change customer images.', 403);
      }
      const photos = [...customerPhotos, ...inventoryPhotos];
      if (command.type === 'stock-details' ? customerPhotos.length > 1 || inventoryPhotos.length > 6 : photos.length > 6) {
        throw new StoreError('Too many photos attached.', 400);
      }
      const images = photos.map((raw, index) => {
        const limit = command.type === "stock-details" ? (index < customerPhotos.length ? 340_000 : 100_000) : photos.length > 1 ? 140_000 : 340_000;
        if (typeof raw !== 'string' || raw.length > limit || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) {
          throw new StoreError('Choose a smaller photo.', 400);
        }
        const bytes = Buffer.from(raw, 'base64');
        if (bytes.length < 4 || bytes[0] !== 255 || bytes[1] !== 216 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217) {
          throw new StoreError('Choose a valid photo.', 400);
        }
        return raw;
      });
      if (images.length) {
        photo = images.length === 1 ? images[0]! : images;
        command.photoHash = createHash('sha256').update(typeof photo === 'string' ? photo : JSON.stringify(photo)).digest('hex');
        if (command.type === 'stock-details') {
          command.inventoryPhotoCount = inventoryPhotos.length;
          if (customerPhotos.length) command.item.imageUrl = inventoryImagePath(command.id);
        }
        else if (images.length > 1) command.photoCount = images.length;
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
        return { ok: true, message: SADAD_REFUND_INSTRUCTION };
      }
    }
    await store.operate(command, actor, Date.now(), Number.isSafeInteger(expectedVersion) ? expectedVersion : undefined, photo, principal);
    revalidatePath('/staff', 'layout');
    if ('bookingId' in command && command.bookingId) revalidatePath(`/staff/bookings/${command.bookingId}`);
    savedDetails = command.type === 'stock-details';
  } catch (error) {
    // The shared store can outlive a reload of this server action in development.
    if (error instanceof Error && error.name === 'StaleVersionError') {
      return { ok: false, status: 409, message: 'The workspace changed while this form was open. Reload the page, review the latest details, and submit again.' };
    }
    if (error instanceof Error && error.name === 'StoreError' && 'status' in error &&
      typeof error.status === 'number' && error.status >= 400 && error.status < 500) {
      return { ok: false, status: error.status, message: error.message };
    }
    console.error('Mini Splash staff operation failed', error instanceof Error ? error.name : 'Unknown error');
    return { ok: false, status: 500, message: 'The server could not finish saving. Reload and check whether your change was saved. If it is missing, try again. If the error returns, contact your workspace administrator.' };
  }
  if (savedDetails) redirect('/staff/inventory#stock-items');
  return { ok: true, message: 'Saved.' };
}

function enforceWritePermission(command: Operation) {
  if (command.type === 'stock' || command.type === 'movement') {
    throw new StoreError('Update the on-hand quantity from the inventory list.', 403);
  }
  const payments = command.type === 'entry' || command.type === 'invoice' || command.type === 'insurance-refund' || command.type === 'amend-booking';
  const inventory = command.type === 'condition' || command.type === 'import-workbook' || command.type === 'stock-details' || command.type === 'count' || command.type === 'resolve';
  if (payments && process.env.STAFF_PAYMENTS_DISABLED === 'true') {
    throw new StoreError('Your staff account does not have permission for this action.', 403);
  }
  if (inventory && process.env.STAFF_STOCK_DISABLED === 'true') {
    throw new StoreError('Your staff account does not have permission for this action.', 403);
  }
}
