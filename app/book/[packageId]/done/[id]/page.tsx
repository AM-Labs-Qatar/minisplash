import { cookies } from 'next/headers';
import { BOOKING_CONFIRM_COOKIE, readBookingConfirmation } from '../../../../../lib/booking/checkout';
import { sharedClubStore } from '../../../../../lib/infrastructure/store/load-public';
import { DoneView } from '../../../done-view';
import { BookFrame } from '../../../shell';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function DonePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ c?: string | string[] }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const fromLink = typeof query.c === 'string' ? query.c : undefined;
  const fromCookie = (await cookies()).get(BOOKING_CONFIRM_COOKIE)?.value;
  const store = sharedClubStore();
  const confirmation = await readBookingConfirmation(store, id, [fromCookie, fromLink]);
  const invoice = confirmation?.invoice ? {
    number: confirmation.invoice.number,
    token: confirmation.token === fromCookie ? undefined : confirmation.token,
  } : undefined;
  return (
    <BookFrame>
      <DoneView receipt={confirmation?.receipt ?? null} invoice={invoice} />
    </BookFrame>
  );
}
