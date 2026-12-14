export class PaymentConfigError extends Error {
  constructor(readonly code: 'APP_ENV_INVALID' | 'SADAD_REQUIRED') {
    super(code);
    this.name = 'PaymentConfigError';
  }
}
