'use client';

import { useActionState, useRef, useEffect } from 'react';
import { ROLE_LABELS, STAFF_ROLES, type StaffIdentity } from '../../../../lib/staff/roles';
import { saveStaffAccount } from './actions';

export function StaffAccountForm({ version, user }: { version: number; user?: StaffIdentity & { enabled: boolean } }) {
  const [result, action, pending] = useActionState(saveStaffAccount, null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (result?.ok && !user) form.current?.reset(); }, [result, user]);
  return <form ref={form} action={action} className="team-account-form">
    <input type="hidden" name="version" value={version} />
    {user && <input type="hidden" name="id" value={user.id} />}
    <div className="field-grid">
      <label className="field">Name<input name="name" defaultValue={user?.name} maxLength={80} required autoComplete="off" /></label>
      <label className="field">Username<input name="username" defaultValue={user?.username} minLength={3} maxLength={40} pattern="[a-zA-Z0-9][a-zA-Z0-9._\-]{2,39}" required autoCapitalize="none" autoCorrect="off" autoComplete="off" /></label>
      <label className="field">Role<select name="role" defaultValue={user?.role ?? 'setup-team'}>{STAFF_ROLES.map(role => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}</select></label>
      <label className="field">{user ? 'New password' : 'Password'}<input name="password" type="password" minLength={12} maxLength={200} required={!user} placeholder={user ? 'Keep current' : undefined} autoComplete="new-password" /></label>
    </div>
    <label className="team-check"><input type="checkbox" name="enabled" defaultChecked={user?.enabled ?? true} /> Account active</label>
    {result && <p role={result.ok ? 'status' : 'alert'} className={`notice${result.ok ? '' : ' warn'}`}>{result.message}</p>}
    <button className="button small dark" type="submit" disabled={pending}>{pending ? 'Saving…' : user ? 'Save account' : 'Create user'}</button>
  </form>;
}
