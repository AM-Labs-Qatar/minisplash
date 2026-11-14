import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { readStaffEnv, sessionIsValid, STAFF_SESSION_COOKIE } from '../infrastructure/auth/staff';
import { sharedClubStore } from '../infrastructure/store/load-public';

export async function requireOperationsStaff() {
  const store = sharedClubStore();
  const env = readStaffEnv(process.env);
  const token = (await cookies()).get(STAFF_SESSION_COOKIE)?.value;
  if (!(await sessionIsValid(token, env, store))) redirect('/staff/login');
  return { store, actor: env.STAFF_USERNAME ?? 'Staff account' };
}
