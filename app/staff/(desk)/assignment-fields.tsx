import { randomUUID } from 'node:crypto';
import type { ClubBooking, ClubState } from '../../../lib/infrastructure/store/types';
import { staffDate } from '../../../lib/staff/desk';
import { OperationForm } from './operation-form';
import { RecordDialog } from './record-dialog';
import { TeamPicker } from './team-picker';

export function BookingAssignment({ booking, state, version }: { booking: ClubBooking; state: ClubState; version: number }) {
  const users = state.staffUsers ?? [];
  const teams = [
    { role: 'event-supervisor', field: 'supervisor', label: 'Event supervisors', ids: booking.crew?.supervisors ?? [] },
    { role: 'setup-team', field: 'setupMember', label: 'Setup team', ids: booking.crew?.setup ?? [] },
  ];
  const hasTeam = teams.some(team => team.ids.length);
  const closed = ['Cancelled', 'Completed'].includes(booking.status);

  return (
    <section className="booking-team-editor panel" aria-label="Assigned team">
      <dl className="booking-team-summary">
        {teams.map(team => (
          <div key={team.role}>
            <dt>{team.label}</dt>
            <dd>{team.ids.map(id => users.find(user => user.id === id)?.name ?? 'Former team member').join(', ') || 'Unassigned'}</dd>
          </div>
        ))}
      </dl>
      {!closed && (
        <RecordDialog key={version} title="Assign team" trigger={hasTeam ? 'Edit team' : 'Assign team'} className="button small dark">
          <div className="team-assignment-dialog">
            <p className="muted">{booking.name || booking.id} · {staffDate(booking.date)}</p>
            <OperationForm id={randomUUID()} version={version} bookingId={booking.id} operation="assign-crew" label="Save team">
              <div className="team-assignment-grid">
                {teams.map(team => {
                  const options = users
                    .filter(user => user.enabled && user.role === team.role)
                    .map(({ id, name, username }) => ({ id, name, username }))
                    .sort((a, b) => a.name.localeCompare(b.name));
                  return (
                    <TeamPicker
                      key={team.role}
                      label={team.label}
                      field={team.field}
                      options={options}
                      assigned={team.ids}
                      unavailable={team.ids.filter(id => !options.some(user => user.id === id))
                        .map(id => users.find(user => user.id === id)?.name ?? 'Former team member')}
                    />
                  );
                })}
              </div>
            </OperationForm>
          </div>
        </RecordDialog>
      )}
    </section>
  );
}
