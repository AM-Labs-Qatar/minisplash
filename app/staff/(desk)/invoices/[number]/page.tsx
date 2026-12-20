import { notFound } from 'next/navigation';
import { requireManagement } from '../../../../../lib/operations/access';
import { InvoicePdfViewer } from './pdf-viewer';

export const metadata = { title: 'Invoice PDF · Mini Splash Staff' };

export default async function InvoicePdfPage({ params, searchParams }: {
  params: Promise<{ number: string }>;
  searchParams: Promise<{ from?: string; view?: string; q?: string }>;
}) {
  const [{ number }, { from, view, q }, { store }] = await Promise.all([params, searchParams, requireManagement()]);
  const { state } = await store.load();
  const invoice = state.operations?.invoices.find(row => row.number === number);
  if (!invoice) notFound();

  const fromBooking = from === 'booking' && state.bookings.some(row => row.id === invoice.bookingId);
  const paramsBack = new URLSearchParams();
  if (view === 'unpaid' || view === 'overdue') paramsBack.set('view', view);
  if (typeof q === 'string' && q) paramsBack.set('q', q);
  const backHref = fromBooking
    ? `/staff/bookings/${encodeURIComponent(invoice.bookingId)}#booking-payment`
    : '/staff/invoices' + (paramsBack.size ? '?' + paramsBack : '');

  return <InvoicePdfViewer
    key={number}
    number={number}
    backHref={backHref}
    backLabel={fromBooking ? 'Back to booking' : 'Back to invoices'}
  />;
}
