import { today } from '../../../../lib/domain/booking';
import { formatQatarTime } from '../../../../lib/domain/qatar-time';
import { customerStockBlocks, customerStockReport } from '../../../../lib/operations/customer-stock';
import { emptyOperations } from '../../../../lib/operations/model';
import { holdState } from '../../../../lib/staff/desk';
import { loadStaffDesk } from '../actions';
import { AvailabilityDesk } from './availability-desk';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const metadata = { title: 'Availability · Staff desk' };

export default async function StaffAvailabilityPage() {
  const snapshot = await loadStaffDesk();
  const ops = snapshot.state.operations ?? emptyOperations();
  const shortfalls = customerStockReport(snapshot.state);
  return (
    <AvailabilityDesk
      version={snapshot.version}
      todayIso={today()}
      state={{ ...holdState(snapshot.state), stockBlocks: customerStockBlocks(shortfalls) }}
      shortfalls={shortfalls}
      stockNames={Object.fromEntries(ops.stock.map(item => [item.sku, item.name]))}
      bookings={snapshot.state.bookings.filter(booking => booking.status !== 'Cancelled').map(booking => ({
        id: booking.id,
        date: booking.date,
        customer: booking.name || booking.id,
        packageName: booking.packageName || booking.packageId,
        status: booking.status,
        time: booking.schedule?.eventTime
          ? formatQatarTime(booking.schedule.eventTime)
          : booking.eventTime
            ? formatQatarTime(booking.eventTime)
            : '',
      }))}
      setup={ops.setup}
      turnaround={ops.turnaround}
    />
  );
}
