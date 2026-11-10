import { today } from '../../../../lib/domain/booking';
import { holdState, staffDate, staffMoney } from '../../../../lib/staff/desk';
import type { ClubBooking } from '../../../../lib/infrastructure/store/types';
import { loadStaffDesk } from '../actions';
import { BookingsDesk, type BookingRow } from './bookings-desk';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const metadata = { title: 'Bookings · Staff desk' };

export default async function StaffBookingsPage() {
  const snapshot = await loadStaffDesk();
  const now = today();
  const bookings = snapshot.state.bookings;
  return (
    <BookingsDesk
      version={snapshot.version}
      rows={[...bookings].sort((left, right) => left.date.localeCompare(right.date)).map((booking) => bookingRow(snapshot.state.packages, booking))}
      requested={bookings.filter((booking) => booking.status === 'Requested').length}
      confirmed={bookings.filter((booking) => booking.status === 'Confirmed' && booking.date >= now).length}
      blocks={holdState(snapshot.state).blocks.filter((block) => block.date >= now).length}
    />
  );
}

function bookingRow(packages: { id: string; no?: string }[], booking: ClubBooking): BookingRow {
  const pkg = packages.find((item) => item.id === booking.packageId);
  const pin = booking.pin ? `${booking.pin.lat},${booking.pin.lng}` : '';
  return {
    id: booking.id,
    date: booking.date,
    amount: booking.quote ?? 0,
    when: staffDate(booking.date),
    packageLabel: pkg?.id === 'custom' || !pkg?.no ? 'Custom package' : `Package ${Number(pkg.no)}`,
    packageName: booking.packageName ?? pkg?.id ?? '',
    status: booking.status,
    name: booking.name ?? '',
    tel: booking.tel ?? '',
    email: booking.email ?? '',
    location: booking.location ?? '',
    notes: booking.notes ?? '',
    policy: booking.policyAcceptance?`Customer policy accepted · ${staffDate(booking.policyAcceptance.acceptedAt.slice(0,10))}`:'',
    quote: staffMoney(typeof booking.quote === 'number' ? booking.quote : 0),
    chosen: booking.chosen ?? [],
    delivery: booking.delivery ? `${booking.delivery.area} · Delivery · ${staffMoney(booking.delivery.fee)}` : '',
    mapUrl: pin ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pin)}` : '',
  };
}
