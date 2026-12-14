'use server';

import { cookies, headers } from 'next/headers';
import { bookingConfirmCookie, checkoutBooking, type CheckoutResult } from '../../lib/booking/checkout';
import { sharedClubStore } from '../../lib/infrastructure/store/load-public';

function productionCookie(): boolean {
  return process.env.NODE_ENV === 'production';
}

export async function placeBooking(input: unknown): Promise<CheckoutResult> {
  const headerStore = await headers();
  const host = headerStore.get('x-forwarded-host') ?? headerStore.get('host') ?? '127.0.0.1:3000';
  const proto = headerStore.get('x-forwarded-proto') ?? (productionCookie() ? 'https' : 'http');
  const origin = `${proto}://${host}`;
  const draft = input as { id?: string; packageId?: string };
  const packageId = typeof draft.packageId === 'string' ? draft.packageId : 'mini';
  const bookingId = typeof draft.id === 'string' ? draft.id : '';
  const forwarded = headerStore.get('x-forwarded-for')?.split(',')[0]?.trim();
  const limitKey = forwarded || headerStore.get('x-real-ip') || 'local';
  const result = await checkoutBooking(sharedClubStore(), input, {
    successUrl: `${origin}/book/${packageId}/done/${bookingId}?paid=1`,
    cancelUrl: `${origin}/book/${packageId}?pay=cancel`,
  }, limitKey);
  if (!result.ok) return result;
  const cookie = bookingConfirmCookie(result.confirm, productionCookie());
  const jar = await cookies();
  jar.set(cookie.name, cookie.value, {
    httpOnly: cookie.httpOnly,
    secure: cookie.secure,
    sameSite: cookie.sameSite,
    path: cookie.path,
    maxAge: cookie.maxAge,
  });
  return result;
}
