import { today } from '../../../../lib/domain/booking';
import { holdState } from '../../../../lib/staff/desk';
import { loadStaffDesk } from '../actions';
import { AvailabilityDesk } from './availability-desk';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const metadata = { title: 'Availability · Staff desk' };

export default async function StaffAvailabilityPage() {
  const snapshot = await loadStaffDesk();
  return <AvailabilityDesk version={snapshot.version} todayIso={today()} state={holdState(snapshot.state)} />;
}
