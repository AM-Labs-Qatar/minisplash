import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { readStaffEnv, staffSessionIdentity, STAFF_SESSION_COOKIE } from '../infrastructure/auth/staff';
import { sharedClubStore } from '../infrastructure/store/load-public';
import { ensureLocalStaffDemo } from '../staff/local-demo';

export async function requireOperationsStaff() {
  await ensureLocalStaffDemo();
  const store = sharedClubStore();
  const token = (await cookies()).get(STAFF_SESSION_COOKIE)?.value;
  const principal = await staffSessionIdentity(token, readStaffEnv(process.env), store);
  if (!principal) redirect('/staff/login');
  return { store, principal, actor: `${principal.name} (@${principal.username})` };
}

export async function requireManagement() {
  const context = await requireOperationsStaff();
  if (context.principal.role !== 'management') redirect('/staff/schedule');
  return context;
}

export async function requireInventoryStaff() {
  const context = await requireOperationsStaff();
  if (context.principal.role === 'event-supervisor') redirect('/staff/schedule');
  return context;
}
