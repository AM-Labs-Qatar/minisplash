import { notFound } from 'next/navigation';
import { quoteState } from '../../../lib/booking/wizard';
import { loadRequestClub } from '../../../lib/store/load-public';
import { BookFrame } from '../shell';
import { BookingWizard } from './wizard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function BookPage({ params }: { params: Promise<{ packageId: string }> }) {
  const { packageId } = await params;
  const state = quoteState(await loadRequestClub());
  const pkg = state.packages.find((item) => item.id === packageId && !item.hidden);
  if (!pkg) notFound();
  return (
    <BookFrame>
      <BookingWizard pkg={pkg} state={state} />
    </BookFrame>
  );
}
