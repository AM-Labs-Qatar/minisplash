import { createHash, timingSafeEqual } from 'node:crypto';

export const STAFF_SESSION_COOKIE = 'ms_staff';

const CREDENTIAL_HEX = /^[a-f0-9]{64}$/i;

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
  maxAge?: 0;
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

function presentedDigest(token: string | undefined, expected: Buffer): Buffer {
  if (token && CREDENTIAL_HEX.test(token)) {
    const decoded = Buffer.from(token, 'hex');
    if (decoded.length === expected.length) return decoded;
  }
  return digest(token ?? '');
}

export function loginStaff(username: string, password: string, env: StaffEnv): StaffLoginResult {
  const expected = staffSecret(env);
  if (!expected) return { ok: false, status: 503 };
  const supplied = digest(`${username}:${password}`);
  if (!timingSafeEqual(supplied, expected)) return { ok: false, status: 401 };
  return { ok: true, token: expected.toString('hex') };
}

export function sessionIsValid(token: string | undefined, env: StaffEnv): boolean {
  const expected = staffSecret(env);
  if (!expected) return false;
  return timingSafeEqual(presentedDigest(token, expected), expected);
}

export function staffSessionCookie(token: string, production: boolean): StaffSessionCookie {
  return {
    name: STAFF_SESSION_COOKIE,
    value: token,
    httpOnly: true,
    secure: production,
    sameSite: 'lax',
    path: '/staff',
  };
}

export function clearStaffSessionCookie(production: boolean): StaffSessionCookie {
  return { ...staffSessionCookie('', production), maxAge: 0 };
}
