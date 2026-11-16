import { onsiteLabels, onsiteSteps } from '../../../../lib/operations/evidence';
import type { ClubBooking } from '../../../../lib/infrastructure/store/types';
import { invoiceBalance, type Operations } from '../../../../lib/operations/model';

export function bookingNextAction(booking: ClubBooking, ops: Operations, date: string) {
  if (!['Requested', 'Confirmed'].includes(booking.status)) return null;
  const phase = ops.reservations.find(row => row.bookingId === booking.id && row.phase !== 'released')?.phase;
  switch (phase) {
    case 'returned': return ['Complete booking', 'Close the booking after the return inspection.', '#delivery-progress'] as const;
    case 'collected': return ['Inspect returned equipment', 'Record what came back ready, damaged or missing.', '#delivery-progress'] as const;
    case 'delivered': {
      const step = booking.visit?.arrival && onsiteSteps.find(key => !booking.visit?.[key]);
      if (step) return [`Record ${onsiteLabels[step].toLowerCase()}`, 'Save the time and add a photo if needed.', '#delivery-progress'] as const;
      return ['Collect equipment', 'Mark the equipment as collected after pickup.', '#delivery-progress'] as const;
    }
    case 'packed': return ['Deliver equipment', 'Mark delivered when the team arrives.', '#delivery-progress'] as const;
  }
  if (booking.date < date && (!phase || phase === 'reserved')) {
    return ['Review past booking', 'Reschedule or cancel this booking.', '#booking-schedule'] as const;
  }
  if (!booking.schedule) return ['Set the schedule', 'Enter delivery, party start and collection times.', '#booking-schedule'] as const;
  if (phase === 'reserved') return ['Pack equipment', 'Check the reserved items and mark them packed.', '#delivery-progress'] as const;
  if (booking.status === 'Requested') {
    const invoice = ops.invoices.findLast(row => row.bookingId === booking.id);
    const billing = invoice && invoiceBalance(invoice, date);
    if (ops.workbookUsage && (!billing || billing.voided)) return ['Issue an invoice', 'Create an invoice before recording payment.', '#booking-payment'] as const;
    if (ops.workbookUsage && billing && billing.balance > 0) return ['Record full payment', 'Record the balance to unlock confirmation.', '#booking-payment'] as const;
    return ['Confirm and reserve stock', 'Confirm the request and reserve the equipment.', '#booking-schedule'] as const;
  }
  return ['Review stock reservation', 'Save the schedule to check and reserve equipment.', '#booking-schedule'] as const;
}
