'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { clientIp, judgeStaffSignIn } from '../../../lib/infrastructure/auth/login-limit';
import {
  clearStaffSessionCookie,
  readStaffEnv,
  revokeStaffSession,
  staffSessionCookie,
  staffSessionIdentity,
  STAFF_SESSION_COOKIE,
} from '../../../lib/infrastructure/auth/staff';
import { sharedClubStore } from '../../../lib/infrastructure/store/load-public';
import { ensureLocalStaffDemo } from '../../../lib/staff/local-demo';

export type StaffSignInState = { status: 401 | 429 | 503 } | null;

function productionCookie(): boolean {
  return process.env.NODE_ENV === 'production';
}

export async function signInStaff(_previous: StaffSignInState, formData: FormData): Promise<StaffSignInState> {
  await ensureLocalStaffDemo();
  const username = String(formData.get('username') ?? '');
  const password = String(formData.get('password') ?? '');
  const headerList = await headers();
  const result = await judgeStaffSignIn(
    sharedClubStore(),
    username,
    password,
    clientIp(headerList.get('x-forwarded-for'), headerList.get('x-real-ip')),
    readStaffEnv(process.env),
  );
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
  const principal = await staffSessionIdentity(result.token, readStaffEnv(process.env), sharedClubStore());
  redirect(principal?.role === 'management' ? '/staff/overview' : '/staff/schedule');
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
