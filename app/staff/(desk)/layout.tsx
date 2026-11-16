import '../../../styles/admin.css';
import type { ReactNode } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { readStaffEnv, sessionIsValid, STAFF_SESSION_COOKIE } from '../../../lib/infrastructure/auth/staff';
import { sharedClubStore } from '../../../lib/infrastructure/store/load-public';
import { signOutStaff } from '../login/actions';
import { StaffNav } from './staff-nav';
import { StaffShell } from './staff-shell';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function StaffDeskLayout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  const token = jar.get(STAFF_SESSION_COOKIE)?.value;
  if (!(await sessionIsValid(token, readStaffEnv(process.env), sharedClubStore()))) redirect('/staff/login');
  return (
    <StaffShell>
      <div className="shell club admin-shell staff-workspace">
        <a className="skip" href="#staff-desk">Skip to content</a>
        <header className="staff-sidebar">
          <div className="sidebar-inner">
            <a className="staff-brand" href="/staff/overview"><img src="/assets/brand-logo.png" alt="Mini Splash"/><span>Staff workspace</span></a>
            <StaffNav /><a className="customer-site-link" href="/" target="_blank" rel="noopener noreferrer">Open customer website ↗</a>
            <form action={signOutStaff}>
              <button className="button small" type="submit">Log out</button>
            </form>
          </div>
        </header>
        <main id="staff-desk" data-staff-shell className="admin" tabIndex={-1}>
          <div className="staff-content">{children}</div>
        </main>
      </div>
    </StaffShell>
  );
}
