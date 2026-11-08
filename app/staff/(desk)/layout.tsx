import type { ReactNode } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { readStaffEnv, sessionIsValid, STAFF_SESSION_COOKIE } from '../../../lib/auth/staff';
import { signOutStaff } from '../login/actions';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function StaffDeskLayout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  const token = jar.get(STAFF_SESSION_COOKIE)?.value;
  if (!sessionIsValid(token, readStaffEnv(process.env))) redirect('/staff/login');
  return (
    <div className="shell admin-shell">
      <a className="skip" href="#staff-desk">Skip to content</a>
      <header className="top">
        <div className="wrap top-inner">
          <h1 className="brand">Staff desk</h1>
          <nav className="navigation" aria-label="Staff">
            <a href="/staff/bookings">Bookings</a>
            <a href="/staff/packages">Packages</a>
            <a href="/staff/availability">Availability</a>
          </nav>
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
