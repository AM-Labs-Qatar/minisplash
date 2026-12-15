import { createHash } from 'node:crypto';

export type SadadDeployment = 'live';
export type SadadChannel = 'callback' | 'webhook';
export type SadadOutcome = 'paid' | 'failed';
export type SadadAttempt = 'paid' | 'processing' | 'failed';

export type SadadStatus = {
  outcome: SadadOutcome;
  attempt: SadadAttempt;
};

export type SadadFact = {
  channel: SadadChannel;
  orderId: string;
  amountFils: number;
  reference: string;
  outcome: SadadOutcome;
  attempt: SadadAttempt;
  eventKey: string;
};

export type SadadVerifyCode =
  | 'INVALID_CALLBACK'
  | 'INVALID_WEBHOOK'
  | 'mode_mismatch'
  | 'conflicting_mode_flags';

export type SadadVerifyResult = { ok: true; fact: SadadFact } | { ok: false; code: SadadVerifyCode };

export type SadadModeResult =
  | { ok: true; presented: 'live' | 'absent' }
  | { ok: false; code: 'mode_mismatch' | 'conflicting_mode_flags' };

export type SadadLaunchInput = {
  merchantId: string;
  secret: string;
  origin: string;
  orderId: string;
  amountFils: number;
  mobile: string;
  language: string;
  now: Date;
};

export type SadadLaunch = {
  action: 'https://sadadqa.com/webpurchase';
  method: 'POST';
  fields: Record<string, string>;
};

const SADAD_ACTION = 'https://sadadqa.com/webpurchase' as const;
const MAX_SADAD_FILS = 10_000_000_000;
const MAX_WHOLE_DIGITS = 12;
const AMOUNT_TEXT = /^\d+(\.\d{1,2})?$/;
const MODE_KEYS = new Set(['istestmode', 'issandboxmode', 'is_test_mode', 'is_sandbox_mode']);

type ChannelSpec = {
  channel: SadadChannel;
  invalid: 'INVALID_CALLBACK' | 'INVALID_WEBHOOK';
  orderKeys: readonly string[];
  amountKey: string;
  statusKey: string;
  referenceKey: string;
  referencePrefix: string;
};

const CALLBACK: ChannelSpec = {
  channel: 'callback',
  invalid: 'INVALID_CALLBACK',
  orderKeys: ['ORDERID', 'website_ref_no'],
  amountKey: 'TXNAMOUNT',
  statusKey: 'transaction_status',
  referenceKey: 'transaction_number',
  referencePrefix: 'sadad-callback:',
};

const WEBHOOK: ChannelSpec = {
  channel: 'webhook',
  invalid: 'INVALID_WEBHOOK',
  orderKeys: ['websiteRefNo'],
  amountKey: 'txnAmount',
  statusKey: 'transactionStatus',
  referenceKey: 'transactionNumber',
  referencePrefix: 'sadad-webhook:',
};

export function filsFromQuoteQar(qar: number): number {
  if (!Number.isSafeInteger(qar) || qar < 0) {
    throw new Error('Quote amount must be a non-negative whole number of QAR');
  }
  const fils = qar * 100;
  if (!Number.isSafeInteger(fils)) throw new Error('Quote amount is out of range');
  return fils;
}

export function formatSadadAmount(fils: number): string {
  if (!Number.isSafeInteger(fils) || fils < 1 || fils > MAX_SADAD_FILS) {
    throw new Error('Sadad amount is out of range');
  }
  const whole = Math.floor(fils / 100);
  const fraction = fils % 100;
  const cents = fraction < 10 ? `0${fraction}` : String(fraction);
  return `${whole}.${cents}`;
}

export function parseSadadAmount(raw: string): number | null {
  if (typeof raw !== 'string' || !AMOUNT_TEXT.test(raw)) return null;
  const dot = raw.indexOf('.');
  const wholeText = dot === -1 ? raw : raw.slice(0, dot);
  const fractionText = dot === -1 ? '' : raw.slice(dot + 1);
  if (wholeText.length > MAX_WHOLE_DIGITS) return null;
  const whole = Number(wholeText);
  const fraction = fractionFils(fractionText);
  if (!Number.isSafeInteger(whole) || fraction === null) return null;
  const fils = whole * 100 + fraction;
  return Number.isSafeInteger(fils) ? fils : null;
}

export function sadadChecksum(secret: string, fields: object): string {
  const record = fieldRecord(fields);
  const keys = Object.keys(record).filter(isSignedKey);
  keys.sort();
  let payload = secret;
  for (const key of keys) payload += fieldText(record[key]);
  return createHash('sha256').update(payload, 'utf8').digest('hex');
}

export function signaturesMatch(left: unknown, right: unknown): boolean {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const a = left.toLowerCase();
  const b = right.toLowerCase();
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let index = 0; index < a.length; index += 1) {
    mismatch |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return mismatch === 0;
}

export function buildSadadLaunch(input: SadadLaunchInput): SadadLaunch {
  if (!credentialText(input.merchantId) || !credentialText(input.secret)) {
    throw new Error('Sadad merchant credentials are required');
  }
  const origin = absoluteOrigin(input.origin);
  const amount = formatSadadAmount(input.amountFils);
  const callback = new URL('/api/payments/callback', origin.base);
  if (input.language === 'ar') callback.searchParams.set('lang', 'ar');
  const fields: Record<string, string> = {
    CALLBACK_URL: callback.toString(),
    MOBILE_NO: typeof input.mobile === 'string' ? input.mobile.replace(/\D/g, '') : '',
    ORDER_ID: input.orderId,
    SADAD_WEBCHECKOUT_PAGE_LANGUAGE: input.language === 'ar' ? 'arb' : 'eng',
    TXN_AMOUNT: amount,
    VERSION: '1.1',
    WEBSITE: origin.hostname,
    merchant_id: input.merchantId,
    txnDate: formatTxnDate(input.now),
  };
  fields.signature = sadadChecksum(input.secret, fields);
  fields['productdetail[0][order_id]'] = input.orderId;
  fields['productdetail[0][amount]'] = amount;
  fields['productdetail[0][quantity]'] = '1';
  return { action: SADAD_ACTION, method: 'POST', fields };
}

export function mapTransactionStatus(raw: unknown): SadadStatus {
  const digits = statusDigits(raw);
  if (digits === null) return { outcome: 'failed', attempt: 'processing' };
  const normalized = digits.replace(/^0+/, '') || '0';
  if (normalized === '3') return { outcome: 'paid', attempt: 'paid' };
  if (normalized === '0' || normalized === '1') return { outcome: 'failed', attempt: 'processing' };
  return { outcome: 'failed', attempt: 'failed' };
}

export function readModeFlag(fields: object, channel: SadadChannel, deployment: SadadDeployment): SadadModeResult {
  if (deployment !== 'live') return { ok: false, code: 'mode_mismatch' };
  const flags = modeFlags(fieldRecord(fields));
  if (flags.length === 0) return { ok: true, presented: 'absent' };

  let sawTest = false;
  let sawLive = false;
  for (const flag of flags) {
    if (isTestFlag(flag)) {
      sawTest = true;
      continue;
    }
    if (channel === 'webhook' || isCallbackLiveFlag(flag)) {
      sawLive = true;
      continue;
    }
    return { ok: false, code: 'conflicting_mode_flags' };
  }
  if (sawTest && sawLive) return { ok: false, code: 'conflicting_mode_flags' };
  if (sawTest) return { ok: false, code: 'mode_mismatch' };
  return { ok: true, presented: 'live' };
}

export function verifySadadCallback(
  fields: unknown,
  secret: string,
  deployment: SadadDeployment,
): SadadVerifyResult {
  return verify(fields, secret, deployment, CALLBACK);
}

export function verifySadadWebhook(
  fields: unknown,
  secret: string,
  deployment: SadadDeployment,
): SadadVerifyResult {
  return verify(fields, secret, deployment, WEBHOOK);
}

function verify(
  fields: unknown,
  secret: string,
  deployment: SadadDeployment,
  spec: ChannelSpec,
): SadadVerifyResult {
  const record = fieldMap(fields);
  if (record === null || typeof secret !== 'string') return { ok: false, code: spec.invalid };
  const provided = record.checksumhash;
  if (typeof provided !== 'string' || provided === '') return { ok: false, code: spec.invalid };
  if (!signaturesMatch(provided, sadadChecksum(secret, record))) return { ok: false, code: spec.invalid };

  const orderId = firstText(record, spec.orderKeys);
  if (orderId === null) return { ok: false, code: spec.invalid };
  const amountFils = textAmount(record[spec.amountKey]);
  if (amountFils === null) return { ok: false, code: spec.invalid };

  const mode = readModeFlag(record, spec.channel, deployment);
  if (!mode.ok) return { ok: false, code: mode.code };

  const status = mapTransactionStatus(record[spec.statusKey]);
  const reference = firstText(record, [spec.referenceKey]) ?? `${spec.referencePrefix}${orderId}`;
  return {
    ok: true,
    fact: {
      channel: spec.channel,
      orderId,
      amountFils,
      reference,
      outcome: status.outcome,
      attempt: status.attempt,
      eventKey: `${spec.channel}:${reference}:${status.outcome}`,
    },
  };
}

function fractionFils(fractionText: string): number | null {
  if (fractionText === '') return 0;
  if (fractionText.length === 1) return Number(fractionText) * 10;
  if (fractionText.length === 2) return Number(fractionText);
  return null;
}

function isSignedKey(key: string): boolean {
  return key !== 'signature' && key !== 'checksumhash' && !key.startsWith('productdetail');
}

function fieldRecord(fields: object): Record<string, unknown> {
  return fields as Record<string, unknown>;
}

function fieldMap(fields: unknown): Record<string, unknown> | null {
  if (fields === null || typeof fields !== 'object' || Array.isArray(fields)) return null;
  return fields as Record<string, unknown>;
}

function fieldText(value: unknown): string {
  if (typeof value === 'symbol') return '';
  return String(value);
}

function credentialText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function absoluteOrigin(origin: string): { base: string; hostname: string } {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    throw new Error('Sadad origin must be an absolute URL');
  }
  if (url.hostname === '' || url.origin === 'null') {
    throw new Error('Sadad origin must be an absolute URL');
  }
  return { base: url.origin, hostname: url.hostname };
}

function formatTxnDate(now: Date): string {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new Error('Sadad txnDate requires a valid date');
  }
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

function statusDigits(raw: unknown): string | null {
  if (typeof raw === 'number') {
    if (!Number.isSafeInteger(raw) || raw < 0) return null;
    return String(raw);
  }
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (!/^\d+$/.test(text)) return null;
  return text;
}

function modeFlags(fields: Record<string, unknown>): unknown[] {
  const values: unknown[] = [];
  for (const key of Object.keys(fields)) {
    if (key.toLowerCase().startsWith('productdetail')) continue;
    if (MODE_KEYS.has(key.toLowerCase())) values.push(fields[key]);
  }
  return values;
}

function isTestFlag(value: unknown): boolean {
  const text = String(value).trim().toLowerCase();
  return text === '1' || text === 'true' || text === 'yes';
}

function isCallbackLiveFlag(value: unknown): boolean {
  const text = String(value).trim().toLowerCase();
  return text === '0' || text === 'false' || text === 'no';
}

function firstText(fields: Record<string, unknown>, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = fields[key];
    if (typeof value === 'string' && value !== '') return value;
  }
  return null;
}

function textAmount(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  return parseSadadAmount(value);
}
