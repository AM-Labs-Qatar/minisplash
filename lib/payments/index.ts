import { PaymentConfigError } from './config-error';
import { demoGateway } from './demo-gateway';
import type { PaymentGateway } from './gateway';
import { sadadGateway } from './sadad-gateway';

export type { CheckoutSession, GatewayPaymentEvent, MoneyCapture, PaymentForm, PaymentGateway } from './gateway';
export { captureAmount } from './gateway';
export { PaymentConfigError };

/** `dev` is the in-process mock. `prod` is Sadad when the merchant id, secret, and public origin are set. */
export function paymentGateway(env: NodeJS.ProcessEnv = process.env): PaymentGateway {
  const mode = env.APP_ENV?.trim();
  if (mode === 'dev') return demoGateway();
  if (mode === 'prod') return sadadGateway(env);
  throw new PaymentConfigError('APP_ENV_INVALID');
}
