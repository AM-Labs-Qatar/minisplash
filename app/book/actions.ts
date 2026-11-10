'use server';

import { cookies } from 'next/headers';
import { bookingConfirmCookie, checkoutBooking, type CheckoutResult } from '../../lib/booking/checkout';
import { sharedClubStore } from '../../lib/infrastructure/store/load-public';

function productionCookie(): boolean {
  return process.env.NODE_ENV === 'production';
}

export async function placeBooking(input: unknown): Promise<CheckoutResult> {
  const result = await checkoutBooking(sharedClubStore(), input);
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
