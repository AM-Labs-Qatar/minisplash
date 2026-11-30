import type { ReactNode } from 'react';
import { requireOperationsStaff } from '../../../lib/operations/access';
import { signOutStaff } from '../login/actions';
import { StaffNavigation } from './staff-nav';
import { StaffShell } from './staff-shell';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function StaffDeskLayout({ children }: { children: ReactNode }) {
  const { principal } = await requireOperationsStaff();
  return (
    <StaffShell>
      <div className="shell club admin-shell staff-workspace">
        <a className="skip" href="#staff-desk">Skip to content</a>
        <StaffNavigation staff={principal} signOut={<form action={signOutStaff}>
          <button className="button small light" type="submit">Log out</button>
        </form>} />
        <main id="staff-desk" data-staff-shell className="admin" tabIndex={-1}>
          <div className="staff-content">{children}</div>
        </main>
      </div>
    </StaffShell>
  );
}
