import { emptyOperations } from '../../../../lib/operations/model';
import { today } from '../../../../lib/domain/booking';
import { holdState } from '../../../../lib/staff/desk';
import { requireOperationsStaff } from '../../../../lib/operations/access';
import { assignedTo } from '../../../../lib/staff/roles';
import { BookingsDesk } from './bookings-desk';
import { bookingFilters, bookingRow, type BookingFilters } from './booking-list';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const metadata = { title: 'Bookings · Staff desk' };

export default async function StaffBookingsPage({ searchParams }: { searchParams: Promise<Partial<BookingFilters>> }) {
  const { store, principal } = await requireOperationsStaff();
  const snapshot = await store.load();
  const now = today();
  const ops = snapshot.state.operations ?? emptyOperations();
  const filters = bookingFilters(await searchParams);
  const bookings = snapshot.state.bookings.filter(booking => assignedTo(booking, principal));
  return (
    <BookingsDesk
      management={principal.role === 'management'}
      initialFilters={filters}
      rows={bookings.map((booking) => bookingRow(snapshot.state.packages, booking, ops, now))}
      requested={bookings.filter((booking) => booking.status === 'Requested').length}
      confirmed={bookings.filter((booking) => booking.status === 'Confirmed' && booking.date >= now).length}
      blocks={principal.role === 'management' ? holdState(snapshot.state).blocks.filter((block) => block.date >= now).length : 0}
    />
  );
}

