import type { ReactNode } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { readStaffEnv, sessionIsValid, STAFF_SESSION_COOKIE } from '../../../lib/auth/staff';
import { sharedClubStore } from '../../../lib/store/load-public';
import { signOutStaff } from '../login/actions';
import { StaffNav } from './staff-nav';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function StaffDeskLayout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  const token = jar.get(STAFF_SESSION_COOKIE)?.value;
  if (!(await sessionIsValid(token, readStaffEnv(process.env), sharedClubStore()))) redirect('/staff/login');
  return (
    <div className="shell club admin-shell">
      <a className="skip" href="#staff-desk">Skip to content</a>
      <header className="top">
        <div className="wrap top-inner">
          <h1 className="brand">Staff desk</h1>
          <StaffNav />
          <form action={signOutStaff}>
            <button className="button small" type="submit">Log out</button>
          </form>
        </div>
      </header>
      <main id="staff-desk" data-staff-shell className="admin" tabIndex={-1}>
        <div className="wrap">{children}</div>
      </main>
    </div>
  );
}
