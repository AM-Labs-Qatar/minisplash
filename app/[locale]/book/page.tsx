import { loadRequestClub } from '../../../lib/infrastructure/store/load-public';
import { quoteState } from '../../../lib/booking/wizard';
import { BookFrame } from './shell';
import { DateEntry } from './date-entry';
import { requireLocale } from '../locale';

export const dynamic = 'force-dynamic';

export default async function BookingEntry({ params }: { params: Promise<{ locale: string }> }) {
  const locale = requireLocale((await params).locale);
  return <BookFrame locale={locale} pathname="/book"><DateEntry state={quoteState(await loadRequestClub())} locale={locale} /></BookFrame>;
}
