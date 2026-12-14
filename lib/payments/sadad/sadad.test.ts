import { describe, expect, it } from 'vitest';
import {
  buildSadadLaunch,
  filsFromQuoteQar,
  formatSadadAmount,
  mapTransactionStatus,
  parseSadadAmount,
  readModeFlag,
  sadadChecksum,
  signaturesMatch,
  verifySadadCallback,
  verifySadadWebhook,
  type SadadLaunchInput,
} from './sadad';

const vectorSecret = 'test-secret';
const hiddenSecret = 'sadad-fixture-9f3c-do-not-ship';
const orderHex = '6b26e7e7825fd47e37db8fee93287463e811406c9c84fb644a75d8056bec50f1';
const launchHex = 'eaea186f3e9b2b7f8e8d8c5d94b3b3eb23e7fff4111cf22b26c531c63f5984ea';
const callbackHex = 'c03cad57d8036ca432918dbaead2dabdeae6d2f0cbc6f7bc64c6792685233fbb';
const launchNow = new Date(2026, 0, 2, 3, 4, 5);

const launchFields = {
  CALLBACK_URL: 'https://preview.example.test/api/payments/callback',
  MOBILE_NO: '97455551234',
  ORDER_ID: 'MS-AABBCCDDEE',
  SADAD_WEBCHECKOUT_PAGE_LANGUAGE: 'eng',
  TXN_AMOUNT: '25.50',
  VERSION: '1.1',
  WEBSITE: 'preview.example.test',
  merchant_id: 'MID-TEST',
  txnDate: '2026-01-02 03:04:05',
};

const callbackFields = {
  MID: 'MID-TEST',
  ORDERID: 'MS-AABBCCDDEE',
  RESPCODE: '1',
  RESPMSG: 'Success',
  STATUS: 'TXN_SUCCESS',
  TXNAMOUNT: '25.50',
  transaction_number: 'txn-9',
  transaction_status: '3',
  website_ref_no: 'MS-AABBCCDDEE',
};

function signed(fields: Record<string, unknown>, secret = vectorSecret): Record<string, unknown> {
  return { ...fields, checksumhash: sadadChecksum(secret, fields) };
}

function launch(overrides: Partial<SadadLaunchInput> = {}): ReturnType<typeof buildSadadLaunch> {
  return buildSadadLaunch({
    merchantId: 'MID-TEST',
    secret: vectorSecret,
    origin: 'https://preview.example.test',
    orderId: 'MS-AABBCCDDEE',
    amountFils: 2550,
    mobile: '+974 5555 1234',
    language: 'en',
    now: launchNow,
    ...overrides,
  });
}

function thrownMessage(run: () => void): string {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(Error);
    return (error as Error).message;
  }
  throw new Error('expected a throw');
}

describe('Sadad amounts', () => {
  it('converts a whole QAR quote into fils', () => {
    expect(filsFromQuoteQar(1250)).toBe(125000);
    expect(filsFromQuoteQar(0)).toBe(0);
    expect(() => filsFromQuoteQar(-1)).toThrow(/non-negative/);
    expect(() => filsFromQuoteQar(1.5)).toThrow(/non-negative/);
    expect(() => filsFromQuoteQar(Number.NaN)).toThrow(/non-negative/);
    expect(() => filsFromQuoteQar(Number.POSITIVE_INFINITY)).toThrow(/non-negative/);
    expect(() => filsFromQuoteQar(Number.MAX_SAFE_INTEGER)).toThrow(/out of range/);
  });

  it('formats 2550 fils as 25.50 and rejects zero, negative, and huge amounts', () => {
    expect(formatSadadAmount(2550)).toBe('25.50');
    expect(formatSadadAmount(5)).toBe('0.05');
    expect(formatSadadAmount(10)).toBe('0.10');
    expect(formatSadadAmount(10_000_000_000)).toBe('100000000.00');
    expect(() => formatSadadAmount(0)).toThrow(/out of range/);
    expect(() => formatSadadAmount(-1)).toThrow(/out of range/);
    expect(() => formatSadadAmount(1.5)).toThrow(/out of range/);
    expect(() => formatSadadAmount(10_000_000_001)).toThrow(/out of range/);
  });

  it('parses Sadad amount text into fils', () => {
    expect(parseSadadAmount('12.34')).toBe(1234);
    expect(parseSadadAmount('10')).toBe(1000);
    expect(parseSadadAmount('10.5')).toBe(1050);
    expect(parseSadadAmount('10.50')).toBe(1050);
    expect(parseSadadAmount('10.05')).toBe(1005);
    expect(parseSadadAmount('999999999999')).toBe(99999999999900);
  });

  it('rejects blank, negative, scientific, huge, and 3-decimal amount text', () => {
    for (const raw of ['', ' ', ' 10', '10 ', '-10', '-0.01', '1e2', '1E2', '10.5e1', '1.234', '10.500', '1234567890123', '1234567890123.00']) {
      expect(parseSadadAmount(raw)).toBeNull();
    }
  });
});

describe('Sadad checksum', () => {
  it('hashes the known order amount and website', () => {
    expect(sadadChecksum(vectorSecret, { ORDER_ID: 'SU-1', TXN_AMOUNT: '10.00', WEBSITE: 'example.test' })).toBe(orderHex);
  });

  it('hashes the launch fields and ignores signature and productdetail', () => {
    expect(sadadChecksum(vectorSecret, launchFields)).toBe(launchHex);
    expect(
      sadadChecksum(vectorSecret, {
        ...launchFields,
        signature: 'ignored',
        'productdetail[0][order_id]': 'MS-AABBCCDDEE',
        'productdetail[0][amount]': '25.50',
        'productdetail[0][quantity]': '1',
      }),
    ).toBe(launchHex);
  });

  it('hashes the callback fields', () => {
    expect(sadadChecksum(vectorSecret, callbackFields)).toBe(callbackHex);
  });

  it('matches uppercase hex and rejects a non-string or a different length', () => {
    expect(signaturesMatch(launchHex, launchHex.toUpperCase())).toBe(true);
    expect(signaturesMatch(undefined, launchHex)).toBe(false);
    expect(signaturesMatch(1, launchHex)).toBe(false);
    expect(signaturesMatch(launchHex, `${launchHex}00`)).toBe(false);
  });
});

describe('Sadad launch form', () => {
  it('posts 2550 fils to Sadad as 25.50 with quantity 1 and no email', () => {
    const form = launch();
    expect(form.action).toBe('https://sadadqa.com/webpurchase');
    expect(form.method).toBe('POST');
    expect(form.fields.TXN_AMOUNT).toBe('25.50');
    expect(form.fields['productdetail[0][amount]']).toBe(form.fields.TXN_AMOUNT);
    expect(form.fields['productdetail[0][quantity]']).toBe('1');
    expect(form.fields['productdetail[0][order_id]']).toBe('MS-AABBCCDDEE');
    expect(form.fields.MOBILE_NO).toBe('97455551234');
    expect(form.fields.SADAD_WEBCHECKOUT_PAGE_LANGUAGE).toBe('eng');
    expect(form.fields.CALLBACK_URL).toBe('https://preview.example.test/api/payments/callback');
    expect(form.fields.WEBSITE).toBe('preview.example.test');
    expect(form.fields.txnDate).toBe('2026-01-02 03:04:05');
    expect(form.fields.VERSION).toBe('1.1');
    expect(form.fields.merchant_id).toBe('MID-TEST');
    expect(form.fields.signature).toBe(launchHex);
    expect(form.fields).not.toHaveProperty('EMAIL');
    expect(JSON.stringify(form)).not.toContain(vectorSecret);
  });

  it('strips a trailing slash from the callback origin', () => {
    const form = launch({ origin: 'https://preview.example.test/' });
    expect(form.fields.CALLBACK_URL).toBe('https://preview.example.test/api/payments/callback');
    expect(form.fields.WEBSITE).toBe('preview.example.test');
    expect(form.fields.signature).toBe(launchHex);
  });

  it('uses Arabic checkout language arb and returns to the Arabic site', () => {
    const fields = launch({ language: 'ar' }).fields;
    expect(fields.SADAD_WEBCHECKOUT_PAGE_LANGUAGE).toBe('arb');
    expect(fields.CALLBACK_URL).toBe('https://preview.example.test/api/payments/callback?lang=ar');
  });

  it('rejects a bad origin, empty credentials, and a non-positive amount without echoing the secret', () => {
    const secretMessage = thrownMessage(() =>
      launch({
        secret: hiddenSecret,
        merchantId: hiddenSecret,
        origin: hiddenSecret,
      }),
    );
    expect(secretMessage).toMatch(/absolute URL/);
    expect(secretMessage).not.toContain(hiddenSecret);

    const amountMessage = thrownMessage(() => launch({ secret: hiddenSecret, amountFils: 0 }));
    expect(amountMessage).toMatch(/out of range/);
    expect(amountMessage).not.toContain(hiddenSecret);
    expect(thrownMessage(() => launch({ secret: hiddenSecret, amountFils: -25 }))).not.toContain(hiddenSecret);
    expect(thrownMessage(() => launch({ secret: hiddenSecret, amountFils: 10_000_000_001 }))).not.toContain(hiddenSecret);

    const credentialMessage = thrownMessage(() => launch({ secret: hiddenSecret, merchantId: '' }));
    expect(credentialMessage).toMatch(/credentials/);
    expect(credentialMessage).not.toContain(hiddenSecret);
    expect(thrownMessage(() => launch({ secret: '   ', merchantId: hiddenSecret }))).not.toContain(hiddenSecret);
    expect(thrownMessage(() => launch({ secret: hiddenSecret, now: new Date(Number.NaN) }))).not.toContain(hiddenSecret);
  });
});

describe('Sadad status', () => {
  it('marks 3 paid, 0 and 1 processing, 2 failed, and non-digits processing', () => {
    expect(mapTransactionStatus('3')).toEqual({ outcome: 'paid', attempt: 'paid' });
    expect(mapTransactionStatus(3)).toEqual({ outcome: 'paid', attempt: 'paid' });
    expect(mapTransactionStatus('0')).toEqual({ outcome: 'failed', attempt: 'processing' });
    expect(mapTransactionStatus('1')).toEqual({ outcome: 'failed', attempt: 'processing' });
    expect(mapTransactionStatus('2')).toEqual({ outcome: 'failed', attempt: 'failed' });
    expect(mapTransactionStatus('Paid')).toEqual({ outcome: 'failed', attempt: 'processing' });
    expect(mapTransactionStatus('')).toEqual({ outcome: 'failed', attempt: 'processing' });
    expect(mapTransactionStatus('   ')).toEqual({ outcome: 'failed', attempt: 'processing' });
    expect(mapTransactionStatus(undefined)).toEqual({ outcome: 'failed', attempt: 'processing' });
  });
});

describe('Sadad callback verification', () => {
  it('verifies a live callback with no mode flag', () => {
    expect(readModeFlag(callbackFields, 'callback', 'live')).toEqual({ ok: true, presented: 'absent' });
    expect(verifySadadCallback({ ...callbackFields, checksumhash: callbackHex }, vectorSecret, 'live')).toEqual({
      ok: true,
      fact: {
        channel: 'callback',
        orderId: 'MS-AABBCCDDEE',
        amountFils: 2550,
        reference: 'txn-9',
        outcome: 'paid',
        attempt: 'paid',
        eventKey: 'callback:txn-9:paid',
      },
    });
  });

  it('accepts an uppercase callback checksum', () => {
    const result = verifySadadCallback(
      { ...callbackFields, checksumhash: callbackHex.toUpperCase() },
      vectorSecret,
      'live',
    );
    expect(result).toMatchObject({ ok: true, fact: { outcome: 'paid', amountFils: 2550 } });
  });

  it('rejects a fake callback signature', () => {
    const fake = `${callbackHex.slice(0, -1)}${callbackHex.endsWith('b') ? 'c' : 'b'}`;
    expect(verifySadadCallback({ ...callbackFields, checksumhash: fake }, vectorSecret, 'live')).toEqual({
      ok: false,
      code: 'INVALID_CALLBACK',
    });
    expect(verifySadadCallback(callbackFields, vectorSecret, 'live')).toEqual({
      ok: false,
      code: 'INVALID_CALLBACK',
    });
  });

  it('does not treat RESPCODE 1 as paid without transaction_status', () => {
    const result = verifySadadCallback(
      signed({
        ORDERID: 'MS-AABBCCDDEE',
        TXNAMOUNT: '25.50',
        transaction_number: 'txn-9',
        RESPCODE: '1',
        RESPMSG: 'Success',
      }),
      vectorSecret,
      'live',
    );
    expect(result).toEqual({
      ok: true,
      fact: {
        channel: 'callback',
        orderId: 'MS-AABBCCDDEE',
        amountFils: 2550,
        reference: 'txn-9',
        outcome: 'failed',
        attempt: 'processing',
        eventKey: 'callback:txn-9:failed',
      },
    });
  });

  it('reads paid, processing, and failed outcomes from transaction_status', () => {
    const cases = [
      ['3', 'paid', 'paid'],
      ['0', 'failed', 'processing'],
      ['1', 'failed', 'processing'],
      ['2', 'failed', 'failed'],
      ['Paid', 'failed', 'processing'],
    ] as const;
    for (const [transaction_status, outcome, attempt] of cases) {
      expect(
        verifySadadCallback(
          signed({
            ORDERID: 'MS-AABBCCDDEE',
            TXNAMOUNT: '10.5',
            transaction_number: 'txn-9',
            transaction_status,
            RESPCODE: '1',
          }),
          vectorSecret,
          'live',
        ),
      ).toMatchObject({ ok: true, fact: { outcome, attempt, amountFils: 1050 } });
    }
  });

  it('reads ORDERID before website_ref_no and fills a callback reference', () => {
    expect(
      verifySadadCallback(
        signed({
          ORDERID: 'MS-PRIMARY',
          website_ref_no: 'MS-OTHER',
          TXNAMOUNT: '10.00',
          transaction_status: '3',
        }),
        vectorSecret,
        'live',
      ),
    ).toMatchObject({
      ok: true,
      fact: {
        orderId: 'MS-PRIMARY',
        reference: 'sadad-callback:MS-PRIMARY',
        eventKey: 'callback:sadad-callback:MS-PRIMARY:paid',
      },
    });
    expect(
      verifySadadCallback(
        signed({
          website_ref_no: 'MS-OTHER',
          TXNAMOUNT: '10.00',
          transaction_number: 'txn-9',
          transaction_status: '3',
        }),
        vectorSecret,
        'live',
      ),
    ).toMatchObject({ ok: true, fact: { orderId: 'MS-OTHER', reference: 'txn-9' } });
  });

  it('treats callback issandboxmode false as live and true as mode_mismatch', () => {
    for (const issandboxmode of [false, 'false', '0', 'no'] as const) {
      const fields = signed({ ...callbackFields, issandboxmode });
      expect(verifySadadCallback(fields, vectorSecret, 'live')).toMatchObject({
        ok: true,
        fact: { outcome: 'paid' },
      });
      expect(readModeFlag(fields, 'callback', 'live')).toEqual({ ok: true, presented: 'live' });
    }
    for (const issandboxmode of [true, 'true', '1', 'yes', 'YES'] as const) {
      expect(
        verifySadadCallback(signed({ ...callbackFields, issandboxmode }), vectorSecret, 'live'),
      ).toEqual({ ok: false, code: 'mode_mismatch' });
    }
  });

  it('ignores a mode flag nested under productdetail', () => {
    const fields = {
      ...callbackFields,
      'productdetail[0][isTestMode]': '1',
      'productdetail[0][issandboxmode]': 'true',
    };
    expect(sadadChecksum(vectorSecret, fields)).toBe(callbackHex);
    expect(verifySadadCallback({ ...fields, checksumhash: callbackHex }, vectorSecret, 'live')).toMatchObject({
      ok: true,
      fact: { outcome: 'paid', attempt: 'paid' },
    });
  });

  it('returns conflicting_mode_flags when callback flags disagree', () => {
    expect(
      verifySadadCallback(signed({ ...callbackFields, isTestMode: '1', issandboxmode: '0' }), vectorSecret, 'live'),
    ).toEqual({ ok: false, code: 'conflicting_mode_flags' });
    expect(verifySadadCallback(signed({ ...callbackFields, issandboxmode: 'maybe' }), vectorSecret, 'live')).toEqual({
      ok: false,
      code: 'conflicting_mode_flags',
    });
  });

  it('rejects a callback with no order id or an unparseable amount', () => {
    expect(
      verifySadadCallback(signed({ TXNAMOUNT: '25.50', transaction_status: '3' }), vectorSecret, 'live'),
    ).toEqual({ ok: false, code: 'INVALID_CALLBACK' });
    expect(
      verifySadadCallback(
        signed({ ORDERID: 'MS-AABBCCDDEE', TXNAMOUNT: '25.555', transaction_status: '3' }),
        vectorSecret,
        'live',
      ),
    ).toEqual({ ok: false, code: 'INVALID_CALLBACK' });
  });
});

describe('Sadad webhook verification', () => {
  function paidWebhook(extra: Record<string, unknown> = {}): Record<string, unknown> {
    return signed({
      websiteRefNo: 'MS-AABBCCDDEE',
      txnAmount: '25.50',
      transactionNumber: 'txn-9',
      transactionStatus: '3',
      ...extra,
    });
  }

  it('verifies a live webhook when isTestMode is 0, the string 0, false, or missing', () => {
    const flags = [0, '0', 'false', undefined] as const;
    for (const isTestMode of flags) {
      const fields = isTestMode === undefined ? paidWebhook() : paidWebhook({ isTestMode });
      expect(verifySadadWebhook(fields, vectorSecret, 'live')).toEqual({
        ok: true,
        fact: {
          channel: 'webhook',
          orderId: 'MS-AABBCCDDEE',
          amountFils: 2550,
          reference: 'txn-9',
          outcome: 'paid',
          attempt: 'paid',
          eventKey: 'webhook:txn-9:paid',
        },
      });
    }
    expect(readModeFlag(paidWebhook(), 'webhook', 'live')).toEqual({ ok: true, presented: 'absent' });
  });

  it('returns mode_mismatch when a live webhook test flag is 1 or true', () => {
    for (const isTestMode of [1, true, '1', 'true', 'yes'] as const) {
      expect(verifySadadWebhook(paidWebhook({ isTestMode }), vectorSecret, 'live')).toEqual({
        ok: false,
        code: 'mode_mismatch',
      });
    }
  });

  it('treats webhook text other than a test value as live', () => {
    expect(verifySadadWebhook(paidWebhook({ isTestMode: 'maybe' }), vectorSecret, 'live')).toMatchObject({
      ok: true,
      fact: { outcome: 'paid' },
    });
  });

  it('rejects a webhook whose invoiceNumber was removed after signing', () => {
    const fields = {
      websiteRefNo: 'MS-AABBCCDDEE',
      txnAmount: '25.50',
      transactionNumber: 'txn-9',
      transactionStatus: '3',
      invoiceNumber: 'INV-9',
    };
    const intact = signed(fields);
    expect(verifySadadWebhook(intact, vectorSecret, 'live')).toMatchObject({
      ok: true,
      fact: { outcome: 'paid', orderId: 'MS-AABBCCDDEE' },
    });
    const dropped = { ...intact };
    delete dropped.invoiceNumber;
    expect(verifySadadWebhook(dropped, vectorSecret, 'live')).toEqual({ ok: false, code: 'INVALID_WEBHOOK' });
  });

  it('keeps message in the signature and out of the fact', () => {
    const message = 'webhook-message-do-not-copy';
    const fields = {
      websiteRefNo: 'MS-AABBCCDDEE',
      txnAmount: '25.50',
      transactionNumber: 'txn-9',
      transactionStatus: '3',
      message,
    };
    const result = verifySadadWebhook(signed(fields), vectorSecret, 'live');
    expect(result).toEqual({
      ok: true,
      fact: {
        channel: 'webhook',
        orderId: 'MS-AABBCCDDEE',
        amountFils: 2550,
        reference: 'txn-9',
        outcome: 'paid',
        attempt: 'paid',
        eventKey: 'webhook:txn-9:paid',
      },
    });
    expect(JSON.stringify(result)).not.toContain(message);
    const dropped = { ...signed(fields) };
    delete dropped.message;
    expect(verifySadadWebhook(dropped, vectorSecret, 'live')).toEqual({ ok: false, code: 'INVALID_WEBHOOK' });
  });

  it('returns INVALID_WEBHOOK when isTestMode changes after signing', () => {
    const fields = {
      websiteRefNo: 'MS-AABBCCDDEE',
      txnAmount: '25.50',
      transactionNumber: 'txn-9',
      transactionStatus: '3',
      isTestMode: '0',
    };
    const tampered = signed(fields);
    tampered.isTestMode = '1';
    expect(verifySadadWebhook(tampered, vectorSecret, 'live')).toEqual({ ok: false, code: 'INVALID_WEBHOOK' });
  });

  it('fills a webhook reference when transactionNumber is missing', () => {
    expect(
      verifySadadWebhook(
        signed({
          websiteRefNo: 'MS-AABBCCDDEE',
          txnAmount: '25.50',
          transactionStatus: '3',
        }),
        vectorSecret,
        'live',
      ),
    ).toEqual({
      ok: true,
      fact: {
        channel: 'webhook',
        orderId: 'MS-AABBCCDDEE',
        amountFils: 2550,
        reference: 'sadad-webhook:MS-AABBCCDDEE',
        outcome: 'paid',
        attempt: 'paid',
        eventKey: 'webhook:sadad-webhook:MS-AABBCCDDEE:paid',
      },
    });
  });

  it('rejects a webhook with a bad checksum, amount, or order id', () => {
    const fields = paidWebhook();
    fields.checksumhash = '00';
    expect(verifySadadWebhook(fields, vectorSecret, 'live')).toEqual({ ok: false, code: 'INVALID_WEBHOOK' });
    expect(
      verifySadadWebhook(
        signed({ websiteRefNo: 'MS-AABBCCDDEE', txnAmount: '25.555', transactionStatus: '3' }),
        vectorSecret,
        'live',
      ),
    ).toEqual({ ok: false, code: 'INVALID_WEBHOOK' });
    expect(verifySadadWebhook(signed({ txnAmount: '25.50', transactionStatus: '3' }), vectorSecret, 'live')).toEqual({
      ok: false,
      code: 'INVALID_WEBHOOK',
    });
  });
});
