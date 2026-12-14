import { demoGateway } from './demo-gateway';
import type { PaymentGateway } from './gateway';

export type { CheckoutSession, GatewayPaymentEvent, MoneyCapture, PaymentGateway } from './gateway';
export { captureAmount } from './gateway';

export class PaymentConfigError extends Error {
  constructor(readonly code: 'APP_ENV_INVALID' | 'SADAD_REQUIRED') {
    super(code);
    this.name = 'PaymentConfigError';
  }
}

/** `dev` is the in-process mock. `prod` never uses it. */
export function paymentGateway(env: NodeJS.ProcessEnv = process.env): PaymentGateway {
  const mode = env.APP_ENV?.trim();
  if (mode === 'dev') return demoGateway();
  if (mode === 'prod') throw new PaymentConfigError('SADAD_REQUIRED');
  throw new PaymentConfigError('APP_ENV_INVALID');
}
