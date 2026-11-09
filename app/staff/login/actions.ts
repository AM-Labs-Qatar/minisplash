'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import {
  clearStaffSessionCookie,
  loginStaff,
  readStaffEnv,
  revokeStaffSession,
  staffSessionCookie,
  STAFF_SESSION_COOKIE,
} from '../../../lib/auth/staff';
import { sharedClubStore } from '../../../lib/store/load-public';

export type StaffSignInState = { status: 401 | 503 } | null;

function productionCookie(): boolean {
  return process.env.NODE_ENV === 'production';
}

export async function signInStaff(_previous: StaffSignInState, formData: FormData): Promise<StaffSignInState> {
  const username = String(formData.get('username') ?? '');
  const password = String(formData.get('password') ?? '');
  const store = sharedClubStore();
  const result = await loginStaff(username, password, readStaffEnv(process.env), store);
  if (!result.ok) return { status: result.status };
  const cookie = staffSessionCookie(result.token, productionCookie());
  const jar = await cookies();
  jar.set(cookie.name, cookie.value, {
    httpOnly: cookie.httpOnly,
    secure: cookie.secure,
    sameSite: cookie.sameSite,
    path: cookie.path,
    maxAge: cookie.maxAge,
  });
  redirect('/staff/bookings');
}

export async function signOutStaff(): Promise<void> {
  const jar = await cookies();
  await revokeStaffSession(jar.get(STAFF_SESSION_COOKIE)?.value, sharedClubStore());
  const cookie = clearStaffSessionCookie(productionCookie());
  jar.set(cookie.name, cookie.value, {
    httpOnly: cookie.httpOnly,
    secure: cookie.secure,
    sameSite: cookie.sameSite,
    path: cookie.path,
    maxAge: cookie.maxAge,
  });
  redirect('/staff/login');
}
