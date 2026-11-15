import { emptyOperations } from '../../../../lib/operations/model';
import { today } from '../../../../lib/domain/booking';
import { holdState } from '../../../../lib/staff/desk';
import { loadStaffDesk } from '../actions';
import { BookingsDesk } from './bookings-desk';
import { bookingFilters, bookingRow, type BookingFilters } from './booking-list';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const metadata = { title: 'Bookings · Staff desk' };

export default async function StaffBookingsPage({ searchParams }: { searchParams: Promise<Partial<BookingFilters>> }) {
  const snapshot = await loadStaffDesk();
  const now = today();
  const ops = snapshot.state.operations ?? emptyOperations();
  const filters = bookingFilters(await searchParams);
  const bookings = snapshot.state.bookings;
  return (
    <BookingsDesk
      initialFilters={filters}
      rows={bookings.map((booking) => bookingRow(snapshot.state.packages, booking, ops, now))}
      requested={bookings.filter((booking) => booking.status === 'Requested').length}
      confirmed={bookings.filter((booking) => booking.status === 'Confirmed' && booking.date >= now).length}
      blocks={holdState(snapshot.state).blocks.filter((block) => block.date >= now).length}
    />
  );
}

