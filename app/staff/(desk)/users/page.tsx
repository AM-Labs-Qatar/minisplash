import { requireManagement } from '../../../../lib/operations/access';
import { ROLE_LABELS } from '../../../../lib/staff/roles';
import { formatQatarDateTime } from '../../../../lib/domain/qatar-time';
import { StaffAccountForm } from '../team/account-form';

export const metadata = { title: 'Users · Mini Splash Staff' };
export default async function UsersPage() {
  const { store } = await requireManagement();
  const { state, version } = await store.load();
  const users = state.staffUsers ?? [];
  return <div className="operations-desk team-desk">
    <header className="staff-page-title"><h1>Users</h1><a className="button small light" href="/staff/schedule">Team schedule</a></header>
    <section className="panel"><h2>Create user</h2><StaffAccountForm version={version} /></section>
    <section className="panel"><h2>Users</h2>
      <p className="muted">The existing Management login keeps full access. Disabling an account keeps its past bookings and records.</p>
      {!users.length && <p>No users yet. Create your first user above.</p>}
      {users.slice().sort((a,b) => a.name.localeCompare(b.name)).map(({ passwordHash: _hash, revision: _revision, createdAt: _created, ...user }) => <details className="team-member" key={`${user.id}:${version}`}>
        <summary><span><strong>{user.name}</strong><small>@{user.username} · {ROLE_LABELS[user.role]}</small></span><span className="staff-role-badge">{user.enabled ? 'Active' : 'Disabled'}</span></summary>
        <StaffAccountForm version={version} user={user} />
      </details>)}
    </section>
    <details className="panel"><summary>Account and assignment activity</summary><ul className="ops-list">{state.operations?.activity.filter(row => row.text.includes('staff account') || row.text.includes('booking team')).slice(-30).reverse().map(row => <li key={row.id}>{row.text}<br /><small>{row.actor} · {formatQatarDateTime(row.at)}</small></li>)}</ul></details>
  </div>;
}
