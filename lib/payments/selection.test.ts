import { afterEach, describe, expect, it, vi } from 'vitest';
import { PaymentConfigError, paymentGateway } from './index';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('payment mode', () => {
  it('uses the mock gateway in dev', () => {
    vi.stubEnv('APP_ENV', 'dev');
    expect(paymentGateway().provider).toBe('demo');
  });

  it('refuses the mock gateway in prod', () => {
    vi.stubEnv('APP_ENV', 'prod');
    expect(() => paymentGateway()).toThrow(PaymentConfigError);
    expect(() => paymentGateway()).toThrow(expect.objectContaining({ code: 'SADAD_REQUIRED' }));
  });

  it('rejects any mode other than dev or prod', () => {
    for (const mode of ['preview', 'local', 'production', '']) {
      vi.stubEnv('APP_ENV', mode);
      expect(() => paymentGateway()).toThrow(expect.objectContaining({ code: 'APP_ENV_INVALID' }));
    }
  });
});
