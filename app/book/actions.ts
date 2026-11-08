'use server';

import { checkoutBooking, type CheckoutResult } from '../../lib/booking/checkout';
import { sharedClubStore } from '../../lib/store/load-public';

export async function placeBooking(input: unknown): Promise<CheckoutResult> {
  return checkoutBooking(sharedClubStore(), input);
}
