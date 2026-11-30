import { requireOperationsStaff } from '../../../../lib/operations/access';
import { today } from '../../../../lib/domain/booking';
import { formatQatarDateTime } from '../../../../lib/domain/qatar-time';
import { assignedTo, ROLE_LABELS } from '../../../../lib/staff/roles';
import { BookingAssignment } from '../assignment-fields';
import { StaffCalendar, type ScheduleEvent } from './calendar';

export const metadata = { title: 'Schedule · Mini Splash Staff' };
export default async function SchedulePage() {
  const { store, principal } = await requireOperationsStaff();
  const { state, version } = await store.load();
  const management = principal.role === 'management';
  const users = new Map(state.staffUsers?.map(user => [user.id, user]));
  const name = (id: string) => users.get(id)?.name ?? 'Former team member';
  const visible = state.bookings.filter(booking => assignedTo(booking, principal)).sort((a,b) => a.date.localeCompare(b.date) || (a.schedule?.eventTime ?? '').localeCompare(b.schedule?.eventTime ?? ''));
  const events: ScheduleEvent[] = visible.map(booking => {
    const crew = [...booking.crew?.supervisors ?? [], ...booking.crew?.setup ?? []];
    const conflict = management && crew.length > 0 && !['Cancelled','Completed'].includes(booking.status) && state.bookings.some(other => other.id !== booking.id && other.date === booking.date && !['Cancelled','Completed'].includes(other.status) && [...other.crew?.supervisors ?? [], ...other.crew?.setup ?? []].some(id => crew.includes(id)));
    return { id:booking.id, date:booking.date, name:booking.name || 'Customer', packageName:booking.packageName || booking.packageId, status:booking.status, area:booking.delivery?.area ?? booking.location ?? '',
      times: booking.schedule ? [['Delivery',booking.schedule.delivery],['Event',booking.schedule.eventTime],['Collection',booking.schedule.collection]].map(([label,value]) => ({label:label!,value:value ? formatQatarDateTime(value) : ''})) : [{label:'Event',value:booking.eventTime || 'Not scheduled'}],
      supervisors:(booking.crew?.supervisors ?? []).map(name), setup:(booking.crew?.setup ?? []).map(name),
      warning:conflict ? 'A team member is assigned to another event on this date. Check the times before saving.' : undefined,
      editor:management ? <BookingAssignment booking={booking} state={state} version={version} /> : undefined,
    };
  });
  return <div className="operations-desk"><header className="staff-page-title"><div><h1>{management ? 'Team schedule' : 'My schedule'}</h1><p>{principal.name} · {ROLE_LABELS[principal.role]}</p></div>{management && <a className="button small light" href="/staff/users">Manage users</a>}</header><StaffCalendar key={version} events={events} today={today()} management={management} /></div>;
}
