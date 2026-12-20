'use client';

import { useActionState, useState } from 'react';
import { signInStaff, type StaffSignInState } from './actions';

const MESSAGES: Record<NonNullable<StaffSignInState>['status'], string> = {
  401: 'Check your username and enter your password again.',
  429: 'Too many sign-in attempts. Try again shortly.',
  503: 'Sign-in is unavailable. Contact your manager.',
};

export function StaffLoginForm() {
  const [username, setUsername] = useState('');
  const [state, action, pending] = useActionState(signInStaff, null);
  return (
    <form action={action} className="panel">
      <label className="field">
        Username
        <input name="username" value={username} onChange={e => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} required />
      </label>
      <label className="field">
        Password
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {state ? <p className="notice warn" role="alert">{MESSAGES[state.status]}</p> : null}
      <button className="button dark" type="submit" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
    </form>
  );
}
