import { randomUUID } from 'node:crypto';
import type { ClubBooking, ClubState } from '../../../lib/infrastructure/store/types';
import { OperationForm } from './operation-form';

export function BookingAssignment({ booking, state, version }: { booking: ClubBooking; state: ClubState; version: number }) {
  const users = state.staffUsers ?? [];
  return <details className="booking-team-editor panel">
    <summary>Assigned team <small>· {booking.crew?.supervisors.length ?? 0} supervisor · {booking.crew?.setup.length ?? 0} setup</small></summary>
    {['Cancelled', 'Completed'].includes(booking.status) ? <p>This booking is closed.</p> : <OperationForm id={randomUUID()} version={version} bookingId={booking.id} operation="assign-crew" label="Save team assignments">
      <div className="team-assignment-grid">{(['event-supervisor', 'setup-team'] as const).map(role => {
        const ids = (role === 'event-supervisor' ? booking.crew?.supervisors : booking.crew?.setup) ?? [];
        const options = users.filter(user => user.enabled && user.role === role);
        return <fieldset key={role}><legend>{role === 'event-supervisor' ? 'Event supervisors' : 'Setup team'}</legend>
          {!options.length && <p>No active accounts. <a href="/staff/users">Create staff accounts</a></p>}
          {options.map(user => <label className="team-check" key={user.id}><input type="checkbox" name={role === 'event-supervisor' ? 'supervisor' : 'setupMember'} value={user.id} defaultChecked={ids.includes(user.id)} /> {user.name} <small>@{user.username}</small></label>)}
          {ids.filter(id => !options.some(user => user.id === id)).map(id => <p className="notice warn" key={id}>{users.find(user => user.id === id)?.name ?? 'Former team member'} is no longer active in this role. Saving removes this assignment.</p>)}
        </fieldset>;
      })}</div>
    </OperationForm>}
  </details>;
}
