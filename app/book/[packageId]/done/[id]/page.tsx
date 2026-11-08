import { readReceipt } from '../../../../../lib/booking/checkout';
import { sharedClubStore } from '../../../../../lib/store/load-public';
import { DoneView } from '../../../done-view';
import { BookFrame } from '../../../shell';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function DonePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const receipt = await readReceipt(sharedClubStore(), id);
  return (
    <BookFrame>
      <DoneView receipt={receipt} />
    </BookFrame>
  );
}
