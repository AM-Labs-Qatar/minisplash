import {parseIsoDate,today} from '../../../lib/domain/booking';
import { notFound } from 'next/navigation';
import { quoteState } from '../../../lib/booking/wizard';
import { loadRequestClub } from '../../../lib/infrastructure/store/load-public';
import { BookFrame } from '../shell';
import { BookingWizard } from '../../../components/booking/wizard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function BookPage({ params,searchParams }: { params: Promise<{ packageId: string }>;searchParams:Promise<{date?:string}> }) {
  const { packageId } = await params;
  const query=await searchParams;
  const initialDate=query.date&&parseIsoDate(query.date)&&query.date>=today()?query.date:null;
  const state = quoteState(await loadRequestClub());
  const pkg = state.packages.find((item) => item.id === packageId && !item.hidden);
  if (!pkg) notFound();
  return (
    <BookFrame>
      <BookingWizard pkg={pkg} state={state} initialDate={initialDate} />
    </BookFrame>
  );
}
