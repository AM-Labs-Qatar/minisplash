import { Workbook } from 'exceljs';
import { today } from '../../../../../lib/domain/booking';
import { qatarPhone } from '../../../../../lib/domain/customer-policy';
import { requireOperationsStaff } from '../../../../../lib/operations/access';
import { addTrackingSheet } from '../../../../../lib/operations/tracking-sheet';
import type { ClubBooking } from '../../../../../lib/infrastructure/store/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const { store } = await requireOperationsStaff();
  const { state } = await store.load();
  const bookings = [...state.bookings].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const customers = new Map<string, ClubBooking[]>();

  for (const booking of bookings) {
    const phone = qatarPhone(booking.tel ?? '').trim();
    const email = booking.email?.trim().toLowerCase();
    const key = /^\d{8}$/.test(phone) ? `phone:${phone}` : email ? `email:${email}` : booking.id;
    const history = customers.get(key) ?? [];
    history.push(booking);
    customers.set(key, history);
  }

  const workbook = new Workbook();
  const summary = [...customers.values()].map(history => {
    const [latest] = history;
    const confirmed = history.filter(booking => booking.status === 'Confirmed' || booking.status === 'Completed').length;
    return {
      confirmed,
      row: [
        latest?.name, history.find(booking => booking.tel)?.tel, history.find(booking => booking.email)?.email,
        latest?.delivery?.area, confirmed, history.length, latest?.date, latest?.id,
      ],
    };
  });
  addTrackingSheet(workbook, 'Customers', [
    'Customer', 'Phone', 'Email', 'Latest area', 'Confirmed or completed', 'Total requests', 'Latest event', 'Latest reference',
  ], summary.sort((a, b) => b.confirmed - a.confirmed).map(customer => customer.row));
  addTrackingSheet(workbook, 'Booking history', [
    'Reference', 'Customer', 'Phone', 'Email', 'Area', 'Event date', 'Package', 'Status',
  ], bookings.map(booking => [
    booking.id, booking.name, booking.tel, booking.email, booking.delivery?.area, booking.date,
    booking.packageName ?? booking.packageId, booking.status,
  ]));

  const file = await workbook.xlsx.writeBuffer();
  return new Response(new Uint8Array(file), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="Mini-Splash-Customers-${today()}.xlsx"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
