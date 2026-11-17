import { parseIsoDate, today } from '../../../../lib/domain/booking';
import { notFound } from 'next/navigation';
import { quoteState } from '../../../../lib/booking/wizard';
import { loadRequestClub } from '../../../../lib/infrastructure/store/load-public';
import { BookFrame } from '../shell';
import { BookingWizard } from '../../../../components/booking/wizard';
import { requireLocale } from '../../locale';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function BookPage({ params, searchParams }: { params: Promise<{ locale: string; packageId: string }>; searchParams: Promise<{ date?: string }> }) {
  const { packageId, locale: rawLocale } = await params;
  const locale = requireLocale(rawLocale);
  const query = await searchParams;
  const initialDate = query.date && parseIsoDate(query.date) && query.date >= today() ? query.date : null;
  const state = quoteState(await loadRequestClub());
  const pkg = state.packages.find((item) => item.id === packageId && !item.hidden);
  if (!pkg) notFound();
  return (
    <BookFrame locale={locale} pathname={`/book/${packageId}`}>
      <BookingWizard pkg={pkg} state={state} initialDate={initialDate} locale={locale} />
    </BookFrame>
  );
}
