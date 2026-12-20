'use client';

import { useActionState, useRef, useEffect, useState } from 'react';
import { ROLE_LABELS, STAFF_ROLES, type StaffIdentity } from '../../../../lib/staff/roles';
import { saveStaffAccount } from './actions';

export function StaffAccountForm({ version, user }: { version: number; user?: StaffIdentity & { enabled: boolean } }) {
  const [result, action, pending] = useActionState(saveStaffAccount, null);
  const [username, setUsername] = useState(user?.username ?? '');
  const [fullName, setFullName] = useState(user?.name ?? '');
  const [role, setRole] = useState<string>(user?.role ?? 'setup-team');
  const [enabled, setEnabled] = useState(user?.enabled ?? true);
  const [submittedName, setSubmittedName] = useState('');
  const duplicate = result && !result.ok && result.message.includes('already in use');
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (result?.ok && !user) {
    setUsername(''); setFullName(''); setRole('setup-team'); setEnabled(true);
    form.current?.reset();
  } }, [result, user]);
  return <form ref={form} action={action} className="team-account-form" onSubmit={event => {
    setSubmittedName(username);
    if (user?.enabled && !enabled && !window.confirm('Disable ' + user.name + '? They will lose access immediately. Past assignments will be kept.')) event.preventDefault();
  }}>
    <input type="hidden" name="version" value={version} />
    {user && <input type="hidden" name="id" value={user.id} />}
    <div className="field-grid">
      <label className="field">Name<input name="name" value={fullName} onChange={e => setFullName(e.target.value)} maxLength={80} required autoComplete="off" /></label>
      <label className="field">Username<input name="username" value={username} onChange={e => setUsername(e.target.value)} minLength={3} maxLength={40} pattern="[a-zA-Z0-9][a-zA-Z0-9._\-]{2,39}" required autoCapitalize="none" autoCorrect="off" autoComplete="off" />
        <small>3–40 letters, numbers, dots, dashes or underscores.</small>
        {duplicate && username === submittedName && <small role="alert" className="field-error">Choose a different username. This one is taken.</small>}
      </label>
      <label className="field">Role<select name="role" value={role} onChange={e => setRole(e.target.value)}>{STAFF_ROLES.map(role => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}</select></label>
      <label className="field">{user ? 'New password' : 'Password'}<input name="password" type="password" minLength={6} required={!user} autoComplete="new-password" /><small>{user ? 'Optional. Leave blank to keep the current password.' : 'Use at least 6 characters.'}</small></label>
    </div>
    <label className="team-check"><input type="checkbox" name="enabled" checked={enabled} onChange={e => setEnabled(e.target.checked)} /> Account active</label>
    {result && !duplicate && <p role={result.ok ? 'status' : 'alert'} className={`notice${result.ok ? '' : ' warn'}`}>{result.message}</p>}
    <button className="button small dark" type="submit" disabled={pending}>{pending ? 'Saving…' : user ? 'Save account' : 'Create user'}</button>
  </form>;
}
