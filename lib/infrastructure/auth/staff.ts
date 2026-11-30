import { verifyStaffPassword } from '../../staff/accounts';
import type { StaffIdentity, StaffUser } from '../../staff/roles';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { ClubStore } from '../store/types';

export const STAFF_SESSION_COOKIE = 'ms_staff';
export const STAFF_SESSION_MAX_AGE = 60 * 60 * 12;

const CREDENTIAL_HEX = /^[a-f0-9]{64}$/i;
const SESSION_TOKEN = /^[A-Za-z0-9_-]{43}$/;

export type StaffEnv = {
  STAFF_USERNAME?: string;
  STAFF_PASSWORD?: string;
  STAFF_CREDENTIAL_SHA256?: string;
};

export type StaffLoginResult =
  | { ok: true; token: string }
  | { ok: false; status: 401 | 503 };

export type StaffSessionCookie = {
  name: typeof STAFF_SESSION_COOKIE;
  value: string;
  httpOnly: true;
  secure: boolean;
  sameSite: 'lax';
  path: '/staff';
  maxAge: number;
};

export function readStaffEnv(source: NodeJS.ProcessEnv): StaffEnv {
  return {
    STAFF_USERNAME: source.STAFF_USERNAME,
    STAFF_PASSWORD: source.STAFF_PASSWORD,
    STAFF_CREDENTIAL_SHA256: source.STAFF_CREDENTIAL_SHA256,
  };
}

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

function staffSecret(env: StaffEnv): Buffer | null {
  const hash = env.STAFF_CREDENTIAL_SHA256 ?? '';
  if (CREDENTIAL_HEX.test(hash)) return Buffer.from(hash, 'hex');
  if (env.STAFF_USERNAME && env.STAFF_PASSWORD) return digest(`${env.STAFF_USERNAME}:${env.STAFF_PASSWORD}`);
  return null;
}

function sessionTag(secret: Buffer): Buffer {
  return createHmac('sha256', secret).update('minisplash-staff-session-v1').digest();
}

function hashToken(token: string | undefined): string | null {
  if (!token || !SESSION_TOKEN.test(token)) return null;
  return createHash('sha256').update(token).digest('hex');
}

function tagMatches(expected: Buffer, stored: string): boolean {
  if (!CREDENTIAL_HEX.test(stored)) return false;
  const presented = Buffer.from(stored, 'hex');
  return presented.length === expected.length && timingSafeEqual(presented, expected);
}

export async function loginStaff(
  username: string,
  password: string,
  env: StaffEnv,
  store: ClubStore,
  now = Date.now(),
): Promise<StaffLoginResult> {
  const expected = staffSecret(env);
  const supplied = digest(`${username}:${password}`);
  let tag: string | null = expected && timingSafeEqual(supplied, expected) ? sessionTag(expected).toString('hex') : null;
  if (!tag) {
    const { state } = await store.load();
    const user = state.staffUsers?.find(row => row.enabled && row.username === username.trim().toLowerCase());
    const valid = await verifyStaffPassword(password, user?.passwordHash ?? `scrypt:${'0'.repeat(32)}:${'0'.repeat(128)}`);
    if (user && valid) tag = userSessionTag(user);
    else return { ok: false, status: !expected && !state.staffUsers?.length ? 503 : 401 };
  }
  const token = randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);
  if (!tokenHash) return { ok: false, status: 503 };
  await store.putStaffSession(tokenHash, now + STAFF_SESSION_MAX_AGE * 1000, tag, now);
  return { ok: true, token };
}

function userSessionTag(user: StaffUser): string {
  return createHmac('sha256', user.passwordHash).update(JSON.stringify([user.id, user.username, user.role, user.revision, user.enabled])).digest('hex');
}

export async function staffSessionIdentity(
  token: string | undefined, env: StaffEnv, store: ClubStore, now = Date.now(),
): Promise<StaffIdentity | null> {
  const tokenHash = hashToken(token);
  if (!tokenHash) return null;
  const row = await store.readStaffSession(tokenHash);
  if (!row) return null;
  if (row.expiresAt > now) {
    const secret = staffSecret(env);
    if (secret && tagMatches(sessionTag(secret), row.secretTag)) {
      return { id: 'legacy-management', name: 'Management', username: env.STAFF_USERNAME ?? 'management', role: 'management' };
    }
    const { state } = await store.load();
    const user = state.staffUsers?.find(user => user.enabled && tagMatches(Buffer.from(userSessionTag(user), 'hex'), row.secretTag));
    if (user) return { id: user.id, name: user.name, username: user.username, role: user.role };
  }
  await store.deleteStaffSession(tokenHash);
  return null;
}

export async function sessionIsValid(
  token: string | undefined, env: StaffEnv, store: ClubStore, now = Date.now(),
): Promise<boolean> {
  return Boolean(await staffSessionIdentity(token, env, store, now));
}

export async function revokeStaffSession(token: string | undefined, store: ClubStore): Promise<void> {
  const tokenHash = hashToken(token);
  if (!tokenHash) return;
  await store.deleteStaffSession(tokenHash);
}

export function staffSessionCookie(token: string, production: boolean): StaffSessionCookie {
  return {
    name: STAFF_SESSION_COOKIE,
    value: token,
    httpOnly: true,
    secure: production,
    sameSite: 'lax',
    path: '/staff',
    maxAge: STAFF_SESSION_MAX_AGE,
  };
}

export function clearStaffSessionCookie(production: boolean): StaffSessionCookie {
  return { ...staffSessionCookie('', production), maxAge: 0 };
}
