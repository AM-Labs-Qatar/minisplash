import { requireOperationsStaff } from '../../../../../../lib/operations/access';
import { invoicePdf } from '../../../../../../lib/operations/pdf';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ number: string }> }) {
  const { store } = await requireOperationsStaff();
  const { number } = await params;
  const { state } = await store.load();
  const invoice = state.operations?.invoices.find(row => row.number === number);
  if (!invoice) return new Response('Invoice not found.', { status: 404 });
  const booking = state.bookings.find(row => row.id === invoice.bookingId);
  const pdf = await invoicePdf(invoice, booking?.inventorySources, booking?.delivery?.zone);
  const disposition = new URL(request.url).searchParams.get('view') === 'inline' ? 'inline' : 'attachment';
  return new Response(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${disposition}; filename="${invoice.number}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
