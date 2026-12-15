import type { InvoiceEntry } from '../operations/model';

export const SADAD_REFUND_INSTRUCTION = 'Refund in the Sadad portal, then mark refunded.';

export function unrefundedCardPayments(entries: InvoiceEntry[]): Array<{ id: string; remaining: number; reference: string }> {
  return entries.flatMap((payment) => {
    if (payment.type !== 'payment' || payment.method !== 'Card online') return [];
    const refunded = entries.reduce((sum, row) => sum + (row.type === 'refund' && row.paymentId === payment.id ? row.amount : 0), 0);
    const remaining = payment.amount - refunded;
    if (remaining <= 0) return [];
    return [{ id: payment.id, remaining, reference: payment.reference }];
  });
}
