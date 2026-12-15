import { afterEach, describe, expect, it, vi } from 'vitest';
import { PaymentConfigError, paymentGateway } from './index';
import { isSadadGateway } from './sadad-gateway';
import { sadadChecksum } from './sadad/sadad';
import type { MoneyCapture } from './gateway';

const secret = 'test-secret';

afterEach(() => {
  vi.unstubAllEnvs();
});

function prodSadad() {
  vi.stubEnv('APP_ENV', 'prod');
  vi.stubEnv('SADAD_MERCHANT_ID', 'MID-TEST');
  vi.stubEnv('SADAD_SECRET_KEY', secret);
  vi.stubEnv('SADAD_PUBLIC_ORIGIN', 'https://preview.example.test');
}

function signed(fields: Record<string, unknown>) {
  return { ...fields, checksumhash: sadadChecksum(secret, fields) };
}

const capture: MoneyCapture = {
  amount: 125000,
  currency: 'QAR',
  bookingId: 'MS-AABBCCDDEE',
  invoiceNumber: '',
  customerEmail: 'sara@example.com',
  description: 'Mini Play',
  successUrl: 'https://preview.example.test/done',
  cancelUrl: 'https://preview.example.test/book',
  mobile: '+974 5555 1234',
  language: 'ar',
};

describe('payment mode', () => {
  it('uses the mock gateway in dev', async () => {
    vi.stubEnv('APP_ENV', 'dev');
    const gateway = paymentGateway();
    expect(gateway.provider).toBe('demo');
    const session = await gateway.createCheckout(capture);
    expect(session.url).toBeNull();
    expect(session.form).toBeUndefined();
    expect(session.provider).toBe('demo');
  });

  it('refuses the mock gateway in prod', () => {
    vi.stubEnv('APP_ENV', 'prod');
    expect(() => paymentGateway()).toThrow(PaymentConfigError);
    expect(() => paymentGateway()).toThrow(expect.objectContaining({ code: 'SADAD_REQUIRED' }));
  });

  it('refuses prod when any Sadad variable is empty or the origin cannot launch', () => {
    for (const key of ['SADAD_MERCHANT_ID', 'SADAD_SECRET_KEY', 'SADAD_PUBLIC_ORIGIN'] as const) {
      prodSadad();
      vi.stubEnv(key, '   ');
      expect(() => paymentGateway()).toThrow(expect.objectContaining({ code: 'SADAD_REQUIRED' }));
    }
    prodSadad();
    vi.stubEnv('SADAD_PUBLIC_ORIGIN', 'not-a-url');
    expect(() => paymentGateway()).toThrow(expect.objectContaining({ code: 'SADAD_REQUIRED' }));
  });

  it('builds a Sadad form in prod and treats a signed test flag as a mode mismatch', async () => {
    prodSadad();
    const gateway = paymentGateway();
    expect(isSadadGateway(gateway)).toBe(true);
    if (!isSadadGateway(gateway)) return;
    const session = await gateway.createCheckout(capture);
    expect(session.provider).toBe('sadad');
    expect(session.url).toBeNull();
    expect(session.form).toMatchObject({
      action: 'https://sadadqa.com/webpurchase',
      method: 'POST',
    });
    expect(session.form?.fields.ORDER_ID).toBe('MS-AABBCCDDEE');
    expect(session.form?.fields.TXN_AMOUNT).toBe('1250.00');
    expect(session.form?.fields.MOBILE_NO).toBe('97455551234');
    expect(session.form?.fields.SADAD_WEBCHECKOUT_PAGE_LANGUAGE).toBe('arb');
    expect(session.form?.fields.signature).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(session)).not.toContain(secret);

    const paid = {
      ORDERID: 'MS-AABBCCDDEE',
      TXNAMOUNT: '1250.00',
      transaction_number: 'txn-9',
      transaction_status: '3',
    };
    expect(gateway.verifyCallback(signed(paid))).toMatchObject({
      ok: true,
      fact: { outcome: 'paid', amountFils: 125000, orderId: 'MS-AABBCCDDEE' },
    });
    expect(gateway.verifyCallback(signed({ ...paid, istestmode: '1' }))).toEqual({
      ok: false,
      code: 'mode_mismatch',
    });
    expect(gateway.verifyWebhook(signed({
      websiteRefNo: 'MS-AABBCCDDEE',
      txnAmount: '1250.00',
      transactionNumber: 'txn-9',
      transactionStatus: '3',
    }))).toMatchObject({ ok: true, fact: { channel: 'webhook', outcome: 'paid' } });
  });

  it('rejects any mode other than dev or prod', () => {
    for (const mode of ['preview', 'local', 'production', '']) {
      vi.stubEnv('APP_ENV', mode);
      expect(() => paymentGateway()).toThrow(expect.objectContaining({ code: 'APP_ENV_INVALID' }));
    }
  });
});
