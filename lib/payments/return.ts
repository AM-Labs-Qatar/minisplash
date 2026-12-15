import type { ClubStore } from '../infrastructure/store/types';
import { paymentGateway } from '.';
import { demoGateway } from './demo-gateway';
import { isSadadGateway } from './sadad-gateway';
import { applyGatewayEvent } from './settle';

const BOOKING_ID = /^MS-[A-F0-9]{10}$/;
const PACKAGE_ID = /^[a-z0-9-]+$/i;
const ORDER_KEYS = ['ORDERID', 'website_ref_no', 'websiteRefNo', 'ORDER_ID'];

/** The browser cannot retry. A bad checksum is a failed result, not an error page. */
export async function handlePaymentCallback(
  request: Request,
  store: ClubStore,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Response> {
  const fields = await readPostedFields(request);
  try {
    const gateway = paymentGateway(env);
    if (!isSadadGateway(gateway)) return callbackPage(env, await resultPath(store, orderIdFrom(fields), true, requestLocale(request)));
    const verified = gateway.verifyCallback(fields);
    if (!verified.ok) return callbackPage(env, await resultPath(store, orderIdFrom(fields), true, requestLocale(request)));
    const fact = verified.fact;
    try {
      await store.settlePayment({
        channel: 'callback',
        bookingId: fact.orderId,
        eventKey: fact.eventKey,
        reference: fact.reference,
        outcome: fact.outcome,
        attempt: fact.attempt,
        amountFils: fact.amountFils,
        now: Date.now(),
      });
    } catch {
      return callbackPage(env, await resultPath(store, fact.orderId, true, requestLocale(request)));
    }
    const declined = fact.outcome === 'failed' && fact.attempt === 'failed';
    return callbackPage(env, await resultPath(store, fact.orderId, declined, requestLocale(request)));
  } catch {
    return callbackPage(env, await resultPath(store, orderIdFrom(fields), true, requestLocale(request)));
  }
}

/** Sadad retries a 500. A bad signature, a duplicate, and a mode mismatch are success. */
export async function handlePaymentWebhook(
  request: Request,
  store: ClubStore,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Response> {
  if (env.APP_ENV?.trim() === 'dev') return demoWebhook(request, store);
  if (env.APP_ENV?.trim() !== 'prod') return sadadError();

  const body = await readJson(request);
  if (!body.ok) return sadadOk();

  try {
    const gateway = paymentGateway(env);
    if (!isSadadGateway(gateway)) return sadadError();
    const verified = gateway.verifyWebhook(body.value);
    if (!verified.ok) return sadadOk();
    const fact = verified.fact;
    await store.settlePayment({
      channel: 'webhook',
      bookingId: fact.orderId,
      eventKey: fact.eventKey,
      reference: fact.reference,
      outcome: fact.outcome,
      attempt: fact.attempt,
      amountFils: fact.amountFils,
      now: Date.now(),
    });
    return sadadOk();
  } catch {
    return sadadError();
  }
}

async function demoWebhook(request: Request, store: ClubStore): Promise<Response> {
  try {
    const event = await demoGateway().parseWebhook(await request.text(), request.headers.get('x-payment-signature'));
    if (!event) return Response.json({ ok: false, code: 'UNRECOGNIZED_EVENT' }, { status: 400 });
    if (event.kind === 'refunded') {
      const result = await applyGatewayEvent(store, event);
      if (!result.ok) return Response.json({ ok: false, code: 'PAYMENT_CONFLICT' }, { status: 409 });
    }
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false, code: 'WEBHOOK_REJECTED' }, { status: 400 });
  }
}

function sadadOk(): Response {
  return Response.json({ status: 'success' });
}

function sadadError(): Response {
  return Response.json({ status: 'error' }, { status: 500 });
}

function callbackPage(env: NodeJS.ProcessEnv, path: string): Response {
  const location = publicLocation(env, path);
  const failed = path.includes('pay=failed');
  const sentence = failed ? 'Payment failed.' : 'Returning to your booking.';
  const safe = escapeHtml(location);
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${safe}"><title>${sentence}</title></head><body><p>${sentence}</p></body></html>`;
  return new Response(html, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      location,
    },
  });
}

async function resultPath(store: ClubStore, orderId: string | null, failed: boolean, locale: 'en' | 'ar'): Promise<string> {
  const prefix = locale === 'ar' ? '/ar' : '';
  const fallback = failed ? `${prefix}/?pay=failed` : `${prefix}/`;
  if (!orderId || !BOOKING_ID.test(orderId)) return fallback;
  try {
    const booking = (await store.load()).state.bookings.find((row) => row.id === orderId);
    const packageId = booking?.packageId;
    if (typeof packageId !== 'string' || !PACKAGE_ID.test(packageId)) return fallback;
    const path = `${prefix}/book/${packageId}/done/${orderId}`;
    return failed ? `${path}?pay=failed` : path;
  } catch {
    return fallback;
  }
}

function requestLocale(request: Request): 'en' | 'ar' {
  try {
    return new URL(request.url).searchParams.get('lang') === 'ar' ? 'ar' : 'en';
  } catch {
    return 'en';
  }
}

function publicLocation(env: NodeJS.ProcessEnv, path: string): string {
  const origin = env.SADAD_PUBLIC_ORIGIN?.trim() ?? '';
  if (!origin) return path;
  try {
    return new URL(path, origin).toString();
  } catch {
    return path;
  }
}

async function readPostedFields(request: Request): Promise<unknown> {
  const text = await request.text();
  const trimmed = text.trim();
  if (trimmed === '') return null;
  const type = request.headers.get('content-type') ?? '';
  if (type.includes('application/json') || trimmed.startsWith('{')) {
    try {
      return JSON.parse(trimmed) as unknown;
    } catch {
      return null;
    }
  }
  const fields: Record<string, string> = {};
  for (const [key, value] of new URLSearchParams(text)) fields[key] = value;
  return fields;
}

async function readJson(request: Request): Promise<{ ok: true; value: unknown } | { ok: false }> {
  try {
    return { ok: true, value: JSON.parse(await request.text()) as unknown };
  } catch {
    return { ok: false };
  }
}

function orderIdFrom(fields: unknown): string | null {
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return null;
  const record = fields as Record<string, unknown>;
  for (const key of ORDER_KEYS) {
    const value = record[key];
    if (typeof value === 'string' && BOOKING_ID.test(value)) return value;
  }
  return null;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"]/g, (char) => {
    if (char === '&') return '&amp;';
    if (char === '<') return '&lt;';
    if (char === '>') return '&gt;';
    return '&quot;';
  });
}
