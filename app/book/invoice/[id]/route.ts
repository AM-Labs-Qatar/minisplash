import { cookies } from 'next/headers';
import { BOOKING_CONFIRM_COOKIE, readBookingConfirmation } from '../../../../lib/booking/checkout';
import { sharedClubStore } from '../../../../lib/infrastructure/store/load-public';
import { invoicePdf } from '../../../../lib/operations/pdf';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const cookie = (await cookies()).get(BOOKING_CONFIRM_COOKIE)?.value;
  const link = request.headers.get('x-booking-confirmation') ?? undefined;
  const confirmation = await readBookingConfirmation(sharedClubStore(), id, [cookie, link]);
  const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
  if (!confirmation?.invoice) return new Response('Invoice unavailable.', { status: 404, headers });

  const { booking, invoice } = confirmation;
  const pdf = await invoicePdf(invoice, booking.inventorySources, booking.delivery?.zone);
  return new Response(new Uint8Array(pdf), {
    headers: {
      ...headers,
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${invoice.number}.pdf"`,
    },
  });
}
