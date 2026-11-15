/** Billing-owned payment gateway port. Adapters live behind this surface. */

export type MoneyCapture = {
  amount: number; // fils
  currency: 'QAR';
  bookingId: string;
  invoiceNumber: string;
  customerEmail: string;
  description: string;
  successUrl: string;
  cancelUrl: string;
};

export type CheckoutSession = {
  id: string;
  provider: 'demo' | 'stripe';
  /** Hosted checkout URL when the customer must leave the site. */
  url: string | null;
  amount: number;
  currency: 'QAR';
  bookingId: string;
  invoiceNumber: string;
};

export type GatewayPaymentEvent = {
  id: string;
  sessionId: string;
  bookingId: string;
  invoiceNumber: string;
  amount: number;
  kind: 'paid' | 'failed' | 'refunded';
  /** Original gateway payment id when kind is refunded. */
  paymentReference?: string;
};

export type RefundRequest = {
  paymentReference: string;
  amount: number;
  reason: string;
  bookingId: string;
  invoiceNumber: string;
};

export interface PaymentGateway {
  readonly provider: 'demo' | 'stripe';
  createCheckout(input: MoneyCapture): Promise<CheckoutSession>;
  /** Demo (and tests) may complete a session without a hosted redirect. */
  completeCheckout?(sessionId: string): Promise<GatewayPaymentEvent>;
  refund(input: RefundRequest): Promise<GatewayPaymentEvent>;
  parseWebhook(rawBody: string, signature: string | null): Promise<GatewayPaymentEvent | null>;
}

export function captureAmount(invoiceTotalFils: number): number {
  const raw = Number(process.env.PAYMENT_DEPOSIT_PERCENT ?? '100');
  const percent = Number.isFinite(raw) ? Math.min(100, Math.max(1, raw)) : 100;
  return Math.max(1, Math.round((invoiceTotalFils * percent) / 100));
}
