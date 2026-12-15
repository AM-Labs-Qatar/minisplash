import { createHash, randomUUID } from 'node:crypto';
import { assertDemoAllowed } from '../infrastructure/guard-error';
import type { CheckoutSession, GatewayPaymentEvent, MoneyCapture, PaymentGateway, RefundRequest } from './gateway';

const sessions = new Map<string, CheckoutSession & { paymentRef: string }>();

/** Dev mock. Posts the ledger entry without an external charge. */
export function demoGateway(): PaymentGateway {
  assertDemoAllowed();
  return {
    provider: 'demo',
    async createCheckout(input: MoneyCapture): Promise<CheckoutSession> {
      const id = `demo_cs_${randomUUID().replace(/-/g, '')}`;
      const paymentRef = `demo_pay_${createHash('sha256').update(id).digest('hex').slice(0, 24)}`;
      const session: CheckoutSession & { paymentRef: string } = {
        id,
        provider: 'demo',
        url: null,
        amount: input.amount,
        currency: input.currency,
        bookingId: input.bookingId,
        invoiceNumber: input.invoiceNumber,
        paymentRef,
      };
      sessions.set(id, session);
      return session;
    },
    async completeCheckout(sessionId: string): Promise<GatewayPaymentEvent> {
      const session = sessions.get(sessionId);
      if (!session) throw new Error('Unknown checkout session.');
      return {
        id: `demo_evt_${sessionId}`,
        sessionId,
        bookingId: session.bookingId,
        invoiceNumber: session.invoiceNumber,
        amount: session.amount,
        kind: 'paid',
        paymentReference: session.paymentRef,
      };
    },
    async refund(input: RefundRequest): Promise<GatewayPaymentEvent> {
      return {
        id: `demo_re_${randomUUID().replace(/-/g, '')}`,
        sessionId: input.paymentReference,
        bookingId: input.bookingId,
        invoiceNumber: input.invoiceNumber,
        amount: input.amount,
        kind: 'refunded',
        paymentReference: input.paymentReference,
      };
    },
    async parseWebhook(rawBody: string, signature: string | null): Promise<GatewayPaymentEvent | null> {
      if (signature !== 'demo') return null;
      const payload = JSON.parse(rawBody) as GatewayPaymentEvent;
      if (!payload?.id || !payload.sessionId || !['paid', 'refunded', 'failed'].includes(payload.kind)) return null;
      return payload;
    },
  };
}
