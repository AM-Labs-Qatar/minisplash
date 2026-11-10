import { cookies } from 'next/headers';
import { BOOKING_CONFIRM_COOKIE, readReceipt } from '../../../../../lib/booking/checkout';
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
  const receipt = (await readReceipt(store, id, fromLink)) ?? (await readReceipt(store, id, fromCookie));
  return (
    <BookFrame>
      <DoneView receipt={receipt} />
    </BookFrame>
  );
}
