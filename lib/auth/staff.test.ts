import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  clearStaffSessionCookie,
  loginStaff,
  sessionIsValid,
  staffSessionCookie,
  type StaffEnv,
} from './staff';

function sha256hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

describe('staff credentials', () => {
  it('timingSafeEqual accepts the username and password digest and rejects a mismatch', () => {
    const env: StaffEnv = { STAFF_USERNAME: 'ada', STAFF_PASSWORD: 'secret' };
    const token = sha256hex('ada:secret');
    expect(loginStaff('ada', 'secret', env)).toEqual({ ok: true, token });
    expect(sessionIsValid(token, env)).toBe(true);
    expect(loginStaff('ada', 'nope', env)).toEqual({ ok: false, status: 401 });
    expect(loginStaff('ada', 'secret-but-longer', env)).toEqual({ ok: false, status: 401 });
    expect(sessionIsValid('abc', env)).toBe(false);
    expect(sessionIsValid(undefined, env)).toBe(false);
  });

  it('timingSafeEqual accepts STAFF_CREDENTIAL_SHA256 ahead of the password pair', () => {
    const token = sha256hex('other:pw');
    const env: StaffEnv = {
      STAFF_CREDENTIAL_SHA256: token.toUpperCase(),
      STAFF_USERNAME: 'ada',
      STAFF_PASSWORD: 'secret',
    };
    expect(loginStaff('ada', 'secret', env)).toEqual({ ok: false, status: 401 });
    expect(loginStaff('other', 'pw', env)).toEqual({ ok: true, token });
    expect(sessionIsValid(token, env)).toBe(true);
    expect(sessionIsValid('f'.repeat(64), env)).toBe(false);
  });

  it('returns 503 when staff env is missing', () => {
    expect(loginStaff('ada', 'secret', {})).toEqual({ ok: false, status: 503 });
    expect(loginStaff('ada', 'secret', { STAFF_USERNAME: 'ada' })).toEqual({ ok: false, status: 503 });
    expect(loginStaff('ada', 'secret', { STAFF_CREDENTIAL_SHA256: 'not-a-hash' })).toEqual({ ok: false, status: 503 });
    expect(sessionIsValid(sha256hex('ada:secret'), {})).toBe(false);
  });

  it('uses the password pair when the credential hash is not 64 hex characters', () => {
    const env: StaffEnv = {
      STAFF_CREDENTIAL_SHA256: 'zz',
      STAFF_USERNAME: 'ada',
      STAFF_PASSWORD: 'secret',
    };
    expect(loginStaff('ada', 'secret', env)).toEqual({ ok: true, token: sha256hex('ada:secret') });
  });

  it('sets an httpOnly cookie and sets secure only in production', () => {
    const token = sha256hex('ada:secret');
    const production = staffSessionCookie(token, true);
    const development = staffSessionCookie(token, false);
    expect(production.httpOnly).toBe(true);
    expect(production.secure).toBe(true);
    expect(production.path).toBe('/staff');
    expect(development.httpOnly).toBe(true);
    expect(development.secure).toBe(false);
    expect(clearStaffSessionCookie(true)).toMatchObject({
      httpOnly: true,
      secure: true,
      value: '',
      maxAge: 0,
      path: '/staff',
    });
  });
});
