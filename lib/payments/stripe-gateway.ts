import { createHmac, timingSafeEqual } from 'node:crypto';
import type { CheckoutSession, GatewayPaymentEvent, MoneyCapture, PaymentGateway, RefundRequest } from './gateway';

/**
 * Stripe Checkout + webhook via HTTPS (no SDK). Requires STRIPE_SECRET_KEY and
 * STRIPE_WEBHOOK_SECRET. QAR amounts are fils (minor units), same as Stripe.
 */
export function stripeGateway(secretKey: string, webhookSecret: string): PaymentGateway {
  return {
    provider: 'stripe',
    async createCheckout(input: MoneyCapture): Promise<CheckoutSession> {
      const body = new URLSearchParams();
      body.set('mode', 'payment');
      body.set('success_url', input.successUrl);
      body.set('cancel_url', input.cancelUrl);
      body.set('customer_email', input.customerEmail);
      body.set('client_reference_id', input.bookingId);
      body.set('metadata[bookingId]', input.bookingId);
      body.set('metadata[invoiceNumber]', input.invoiceNumber);
      body.set('line_items[0][quantity]', '1');
      body.set('line_items[0][price_data][currency]', 'qar');
      body.set('line_items[0][price_data][unit_amount]', String(input.amount));
      body.set('line_items[0][price_data][product_data][name]', input.description);
      const session = await stripeFetch<{ id: string; url: string | null }>(secretKey, '/v1/checkout/sessions', body);
      return {
        id: session.id,
        provider: 'stripe',
        url: session.url,
        amount: input.amount,
        currency: 'QAR',
        bookingId: input.bookingId,
        invoiceNumber: input.invoiceNumber,
      };
    },
    async refund(input: RefundRequest): Promise<GatewayPaymentEvent> {
      const body = new URLSearchParams();
      body.set('payment_intent', input.paymentReference);
      body.set('amount', String(input.amount));
      body.set('reason', 'requested_by_customer');
      body.set('metadata[bookingId]', input.bookingId);
      body.set('metadata[invoiceNumber]', input.invoiceNumber);
      const refund = await stripeFetch<{ id: string; payment_intent: string; amount: number }>(secretKey, '/v1/refunds', body);
      return {
        id: refund.id,
        sessionId: refund.payment_intent,
        bookingId: input.bookingId,
        invoiceNumber: input.invoiceNumber,
        amount: refund.amount,
        kind: 'refunded',
        paymentReference: typeof refund.payment_intent === 'string' ? refund.payment_intent : input.paymentReference,
      };
    },
    async parseWebhook(rawBody: string, signature: string | null): Promise<GatewayPaymentEvent | null> {
      if (!signature || !verifyStripeSignature(rawBody, signature, webhookSecret)) return null;
      const event = JSON.parse(rawBody) as {
        id: string;
        type: string;
        data?: { object?: Record<string, unknown> };
      };
      const object = event.data?.object ?? {};
      if (event.type === 'checkout.session.completed') {
        const bookingId = String(object.client_reference_id ?? (object.metadata as { bookingId?: string } | undefined)?.bookingId ?? '');
        const invoiceNumber = String((object.metadata as { invoiceNumber?: string } | undefined)?.invoiceNumber ?? '');
        const amount = Number(object.amount_total ?? 0);
        const paymentIntent = String(object.payment_intent ?? object.id);
        if (!bookingId || !invoiceNumber || !Number.isSafeInteger(amount) || amount <= 0) return null;
        return {
          id: event.id,
          sessionId: String(object.id),
          bookingId,
          invoiceNumber,
          amount,
          kind: 'paid',
          paymentReference: paymentIntent,
        };
      }
      if (event.type === 'charge.refunded') {
        const paymentIntent = String(object.payment_intent ?? '');
        const amount = Number(object.amount_refunded ?? object.amount ?? 0);
        const meta = (object.metadata ?? {}) as { bookingId?: string; invoiceNumber?: string };
        if (!paymentIntent || !meta.bookingId || !meta.invoiceNumber) return null;
        return {
          id: event.id,
          sessionId: paymentIntent,
          bookingId: meta.bookingId,
          invoiceNumber: meta.invoiceNumber,
          amount,
          kind: 'refunded',
          paymentReference: paymentIntent,
        };
      }
      return null;
    },
  };
}

async function stripeFetch<T>(secretKey: string, path: string, body: URLSearchParams): Promise<T> {
  const response = await fetch(`https://api.stripe.com${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });
  const json = (await response.json()) as T & { error?: { message?: string } };
  if (!response.ok) throw new Error(json.error?.message || 'Stripe request failed.');
  return json;
}

function verifyStripeSignature(payload: string, header: string, secret: string): boolean {
  const parts = Object.fromEntries(header.split(',').map((piece) => {
    const [key, ...rest] = piece.split('=');
    return [key?.trim(), rest.join('=')];
  }));
  const timestamp = parts.t;
  const signature = parts.v1;
  if (!timestamp || !signature) return false;
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > 300) return false;
  const expected = createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
  try {
    return timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch {
    return false;
  }
}
