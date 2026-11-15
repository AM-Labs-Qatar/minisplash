import { demoGateway } from './demo-gateway';
import type { PaymentGateway } from './gateway';
import { stripeGateway } from './stripe-gateway';

export type { CheckoutSession, GatewayPaymentEvent, MoneyCapture, PaymentGateway } from './gateway';
export { captureAmount } from './gateway';

export function paymentGateway(): PaymentGateway {
  const secret = process.env.STRIPE_SECRET_KEY?.trim();
  const webhook = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (secret && webhook) return stripeGateway(secret, webhook);
  return demoGateway();
}
