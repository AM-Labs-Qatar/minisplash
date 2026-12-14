import { PaymentConfigError } from './config-error';
import type { CheckoutSession, GatewayPaymentEvent, MoneyCapture, PaymentGateway, RefundRequest } from './gateway';
import {
  buildSadadLaunch,
  verifySadadCallback,
  verifySadadWebhook,
  type SadadVerifyResult,
} from './sadad/sadad';

export type SadadGateway = PaymentGateway & {
  provider: 'sadad';
  verifyCallback(fields: unknown): SadadVerifyResult;
  verifyWebhook(fields: unknown): SadadVerifyResult;
};

export function isSadadGateway(gateway: PaymentGateway): gateway is SadadGateway {
  return gateway.provider === 'sadad';
}

/** Prod gateway. The merchant secret signs launches and callbacks. There is no outbound Sadad call. */
export function sadadGateway(env: NodeJS.ProcessEnv): SadadGateway {
  const merchantId = env.SADAD_MERCHANT_ID?.trim() ?? '';
  const secret = env.SADAD_SECRET_KEY?.trim() ?? '';
  const origin = env.SADAD_PUBLIC_ORIGIN?.trim() ?? '';
  if (!merchantId || !secret || !origin) throw new PaymentConfigError('SADAD_REQUIRED');
  try {
    buildSadadLaunch({
      merchantId,
      secret,
      origin,
      orderId: 'MS-0000000000',
      amountFils: 100,
      mobile: '0',
      language: 'en',
      now: new Date(0),
    });
  } catch {
    throw new PaymentConfigError('SADAD_REQUIRED');
  }

  return {
    provider: 'sadad',
    async createCheckout(input: MoneyCapture): Promise<CheckoutSession> {
      const form = buildSadadLaunch({
        merchantId,
        secret,
        origin,
        orderId: input.bookingId,
        amountFils: input.amount,
        mobile: input.mobile ?? '',
        language: input.language ?? 'en',
        now: new Date(),
      });
      return {
        id: `sadad:${input.bookingId}`,
        provider: 'sadad',
        url: null,
        form,
        amount: input.amount,
        currency: input.currency,
        bookingId: input.bookingId,
        invoiceNumber: input.invoiceNumber,
      };
    },
    async refund(input: RefundRequest): Promise<GatewayPaymentEvent> {
      return {
        id: `sadad-refund:${input.paymentReference}:${input.amount}`,
        sessionId: input.paymentReference,
        bookingId: input.bookingId,
        invoiceNumber: input.invoiceNumber,
        amount: input.amount,
        kind: 'refunded',
        paymentReference: input.paymentReference,
      };
    },
    async parseWebhook(): Promise<GatewayPaymentEvent | null> {
      return null;
    },
    verifyCallback(fields: unknown): SadadVerifyResult {
      return verifySadadCallback(fields, secret, 'live');
    },
    verifyWebhook(fields: unknown): SadadVerifyResult {
      return verifySadadWebhook(fields, secret, 'live');
    },
  };
}
