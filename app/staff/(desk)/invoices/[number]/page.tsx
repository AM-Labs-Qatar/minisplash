import { notFound } from 'next/navigation';
import { requireOperationsStaff } from '../../../../../lib/operations/access';
import { InvoicePdfViewer } from './pdf-viewer';

export const metadata = { title: 'Invoice PDF · Mini Splash Staff' };

export default async function InvoicePdfPage({ params, searchParams }: {
  params: Promise<{ number: string }>;
  searchParams: Promise<{ from?: string; view?: string }>;
}) {
  const [{ number }, { from, view }, { store }] = await Promise.all([params, searchParams, requireOperationsStaff()]);
  const { state } = await store.load();
  const invoice = state.operations?.invoices.find(row => row.number === number);
  if (!invoice) notFound();

  const fromBooking = from === 'booking' && state.bookings.some(row => row.id === invoice.bookingId);
  const backHref = fromBooking
    ? `/staff/bookings/${encodeURIComponent(invoice.bookingId)}#booking-payment`
    : '/staff/invoices' + (view === 'unpaid' || view === 'overdue' ? `?view=${view}` : '');

  return <InvoicePdfViewer
    key={number}
    number={number}
    backHref={backHref}
    backLabel={fromBooking ? 'Back to booking' : 'Back to invoices'}
  />;
}
