import { today } from '../../../../lib/domain/booking';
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
      setup={ops.setup}
      turnaround={ops.turnaround}
    />
  );
}
