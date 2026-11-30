import { requireManagement } from '../../../../lib/operations/access';
import { ROLE_LABELS } from '../../../../lib/staff/roles';
import { formatQatarDateTime } from '../../../../lib/domain/qatar-time';
import { Icon } from '../../../../components/ui/icons';
import { RecordDialog } from '../record-dialog';
import { StaffAccountForm } from '../team/account-form';

export const metadata = { title: 'Users · Mini Splash Staff' };
export default async function UsersPage() {
  const { store } = await requireManagement();
  const { state, version } = await store.load();
  const users = state.staffUsers ?? [];
  return <div className="operations-desk team-desk">
    <header className="staff-page-title"><h1>Users</h1><RecordDialog title="Create user" trigger="Create user"><StaffAccountForm version={version} /></RecordDialog></header>
    <section className="panel employee-list" aria-label="Staff accounts">
      {!users.length && <p>No users yet. Choose Create user to get started.</p>}
      {users.slice().sort((a,b) => a.name.localeCompare(b.name)).map(({ passwordHash: _hash, revision: _revision, createdAt: _created, ...user }) => <RecordDialog key={`${user.id}:${version}`} title={user.name} className="employee-record" trigger={<><span><strong>{user.name}</strong><small>{user.username} · {ROLE_LABELS[user.role]}</small></span><span className="staff-role-badge">{user.enabled ? 'Active' : 'Disabled'}</span><Icon name="externalLink" /></>}>
        <StaffAccountForm version={version} user={user} />
      </RecordDialog>)}
    </section>
    <details className="panel"><summary>Account and assignment activity</summary><ul className="ops-list">{state.operations?.activity.filter(row => row.text.includes('staff account') || row.text.includes('booking team')).slice(-30).reverse().map(row => <li key={row.id}>{row.text}<br /><small>{row.actor} · {formatQatarDateTime(row.at)}</small></li>)}</ul></details>
  </div>;
}
