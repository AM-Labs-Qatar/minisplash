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
      if (input.customerEmail) body.set('customer_email', input.customerEmail);
      body.set('client_reference_id', input.bookingId);
      body.set('metadata[bookingId]', input.bookingId);
      body.set('metadata[invoiceNumber]', input.invoiceNumber);
      body.set('payment_intent_data[metadata][bookingId]', input.bookingId);
      body.set('payment_intent_data[metadata][invoiceNumber]', input.invoiceNumber);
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
        if (object.payment_status && object.payment_status !== 'paid') return null;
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
        const meta = (object.metadata ?? {}) as { bookingId?: string; invoiceNumber?: string };
        const refunds = object.refunds as { data?: Array<{ id?: string; amount?: number; metadata?: { bookingId?: string; invoiceNumber?: string } }> } | undefined;
        const latest = refunds?.data?.[0];
        const amount = Number(latest?.amount ?? object.amount ?? 0);
        const bookingId = meta.bookingId ?? latest?.metadata?.bookingId;
        const invoiceNumber = meta.invoiceNumber ?? latest?.metadata?.invoiceNumber;
        if (!paymentIntent || !bookingId || !invoiceNumber || !Number.isSafeInteger(amount) || amount <= 0) return null;
        return {
          id: String(latest?.id ?? event.id),
          sessionId: paymentIntent,
          bookingId,
          invoiceNumber,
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
  const pieces = header.split(',').map((piece) => piece.trim());
  const timestamp = pieces.find((piece) => piece.startsWith('t='))?.slice(2);
  const signatures = pieces.filter((piece) => piece.startsWith('v1=')).map((piece) => piece.slice(3));
  if (!timestamp || !signatures.length) return false;
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > 300) return false;
  const expected = createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
  const expectedBuf = Buffer.from(expected);
  for (const signature of signatures) {
    try {
      const presented = Buffer.from(signature);
      if (presented.length === expectedBuf.length && timingSafeEqual(expectedBuf, presented)) return true;
    } catch {
      // try next signature
    }
  }
  return false;
}
