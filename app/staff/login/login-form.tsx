'use client';

import { useActionState } from 'react';
import { signInStaff, type StaffSignInState } from './actions';

const MESSAGES: Record<NonNullable<StaffSignInState>['status'], string> = {
  401: 'The username or password is incorrect.',
  429: 'Too many sign-in attempts. Try again shortly.',
  503: 'Staff credentials are unavailable.',
};

export function StaffLoginForm() {
  const [state, action, pending] = useActionState(signInStaff, null);
  return (
    <form action={action} className="panel">
      <label className="field">
        Username
        <input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
      </label>
      <label className="field">
        Password
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {state ? <p className="notice warn" role="alert">{MESSAGES[state.status]}</p> : null}
      <button className="button dark" type="submit" disabled={pending}>Sign in</button>
    </form>
  );
}
