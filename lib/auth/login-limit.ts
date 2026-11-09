import type { ClubStore } from '../store/types';
import { loginStaff, type StaffEnv, type StaffLoginResult } from './staff';

// Counts live in the club database: Turso shares one window across serverless
// instances, and the in-memory demo database is already one process.
// The client address is the first forwarded hop, which a caller can spoof;
// the username window still applies when that address is missing or forged.
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const USERNAME_FAILURE_LIMIT = 5;
export const IP_FAILURE_LIMIT = 20;

export type StaffSignInDecision = StaffLoginResult | { ok: false; status: 429 };

export function clientIp(forwardedFor: string | null, realIp: string | null): string {
  const forwarded = forwardedFor?.split(',')[0]?.trim() ?? '';
  if (isIp(forwarded)) return forwarded;
  const real = realIp?.trim() ?? '';
  if (isIp(real)) return real;
  return '';
}

export function loginSubjects(username: string, ip: string): { user: string; ip: string | null } {
  const name = Buffer.from(username.trim().toLowerCase().slice(0, 80)).toString('base64url').slice(0, 120);
  const address = ip ? Buffer.from(ip.toLowerCase()).toString('base64url').slice(0, 120) : '';
  return { user: `u:${name}`, ip: address ? `ip:${address}` : null };
}

export async function judgeStaffSignIn(
  store: ClubStore,
  username: string,
  password: string,
  ip: string,
  env: StaffEnv,
  now = Date.now(),
): Promise<StaffSignInDecision> {
  const name = username.slice(0, 200);
  const subjects = loginSubjects(name, ip);
  if (await loginBlocked(store, subjects, now)) return { ok: false, status: 429 };
  const result = await loginStaff(name, password, env, store, now);
  if (!result.ok) {
    if (result.status === 401 && (await recordLoginFailure(store, subjects, now))) return { ok: false, status: 429 };
    return result;
  }
  await clearLoginFailures(store, subjects);
  return result;
}

async function loginBlocked(
  store: ClubStore,
  subjects: { user: string; ip: string | null },
  now: number,
): Promise<boolean> {
  if (await overLimit(store, subjects.user, USERNAME_FAILURE_LIMIT, now)) return true;
  return Boolean(subjects.ip && (await overLimit(store, subjects.ip, IP_FAILURE_LIMIT, now)));
}

async function overLimit(store: ClubStore, subject: string, limit: number, now: number): Promise<boolean> {
  const row = await store.readLoginFailure(subject);
  if (!row || now - row.windowStarted >= LOGIN_WINDOW_MS) return false;
  return row.failures >= limit;
}

async function recordLoginFailure(
  store: ClubStore,
  subjects: { user: string; ip: string | null },
  now: number,
): Promise<boolean> {
  const user = await store.bumpLoginFailure(subjects.user, now, LOGIN_WINDOW_MS);
  let limited = user.failures >= USERNAME_FAILURE_LIMIT;
  if (subjects.ip) {
    const address = await store.bumpLoginFailure(subjects.ip, now, LOGIN_WINDOW_MS);
    if (address.failures >= IP_FAILURE_LIMIT) limited = true;
  }
  return limited;
}

async function clearLoginFailures(store: ClubStore, subjects: { user: string; ip: string | null }): Promise<void> {
  await store.clearLoginFailure(subjects.user);
  if (subjects.ip) await store.clearLoginFailure(subjects.ip);
}

function isIp(value: string): boolean {
  if (!value || value.length > 64) return false;
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(value)) return value.split('.').every((part) => Number(part) <= 255);
  return value.includes(':') && /^[0-9a-fA-F:]+$/.test(value);
}
