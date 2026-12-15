import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createMemoryStore } from '../store/memory-store';
import type { ClubStore } from '../store/types';
import {
  clearStaffSessionCookie,
  loginStaff,
  revokeStaffSession,
  sessionIsValid,
  STAFF_SESSION_MAX_AGE,
  staffSessionCookie,
  type StaffEnv,
} from './staff';
import { testPassword } from '../../testing/credentials';

const PASSWORD = testPassword();

function sha256hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

async function withStore(run: (store: ClubStore) => Promise<void>): Promise<void> {
  const store = createMemoryStore();
  try {
    await run(store);
  } finally {
    store.close();
  }
}

describe('staff credentials', () => {
  it('issues an expiring session token that is not the password digest', async () => {
    const env: StaffEnv = { STAFF_USERNAME: 'ada', STAFF_PASSWORD: PASSWORD };
    const digest = sha256hex('ada:secret');
    const issuedAt = 1_700_000_000_000;
    await withStore(async (store) => {
      const first = await loginStaff('ada', PASSWORD, env, store, issuedAt);
      const second = await loginStaff('ada', PASSWORD, env, store, issuedAt);
      expect(first).toMatchObject({ ok: true });
      expect(second).toMatchObject({ ok: true });
      if (!first.ok || !second.ok) return;
      expect(first.token).not.toBe(digest);
      expect(first.token).not.toBe(second.token);
      expect(JSON.stringify(await store.load())).not.toContain(first.token);
      expect(await sessionIsValid(first.token, env, store, issuedAt)).toBe(true);
      expect(await sessionIsValid(first.token, env, store, issuedAt + STAFF_SESSION_MAX_AGE * 1000 - 1)).toBe(true);
      expect(await sessionIsValid(first.token, env, store, issuedAt + STAFF_SESSION_MAX_AGE * 1000)).toBe(false);
      expect(await sessionIsValid(digest, env, store, issuedAt)).toBe(false);
      expect(await sessionIsValid('abc', env, store, issuedAt)).toBe(false);
      expect(await sessionIsValid(undefined, env, store, issuedAt)).toBe(false);
      expect(await loginStaff('ada', 'nope', env, store, issuedAt)).toEqual({ ok: false, status: 401 });
      expect(await loginStaff('ada', testPassword(), env, store, issuedAt)).toEqual({ ok: false, status: 401 });
    });
  });

  it('accepts STAFF_CREDENTIAL_SHA256 ahead of the password pair and drops sessions when it changes', async () => {
    const digest = sha256hex('other:pw');
    const env: StaffEnv = {
      STAFF_CREDENTIAL_SHA256: digest.toUpperCase(),
      STAFF_USERNAME: 'ada',
      STAFF_PASSWORD: PASSWORD,
    };
    await withStore(async (store) => {
      expect(await loginStaff('ada', PASSWORD, env, store)).toEqual({ ok: false, status: 401 });
      const login = await loginStaff('other', 'pw', env, store);
      expect(login.ok).toBe(true);
      if (!login.ok) return;
      expect(login.token).not.toBe(digest);
      expect(await sessionIsValid(login.token, env, store)).toBe(true);
      expect(await sessionIsValid(digest, env, store)).toBe(false);
      expect(await sessionIsValid('f'.repeat(64), env, store)).toBe(false);
      const rotated: StaffEnv = { STAFF_CREDENTIAL_SHA256: sha256hex('other:next') };
      expect(await sessionIsValid(login.token, rotated, store)).toBe(false);
      expect(await sessionIsValid(login.token, env, store)).toBe(false);
    });
  });

  it('revokes one session without ending another login', async () => {
    const env: StaffEnv = { STAFF_USERNAME: 'ada', STAFF_PASSWORD: PASSWORD };
    await withStore(async (store) => {
      const desk = await loginStaff('ada', PASSWORD, env, store);
      const phone = await loginStaff('ada', PASSWORD, env, store);
      if (!desk.ok || !phone.ok) throw new Error('expected both logins to succeed');
      await revokeStaffSession(desk.token, store);
      expect(await sessionIsValid(desk.token, env, store)).toBe(false);
      expect(await sessionIsValid(phone.token, env, store)).toBe(true);
    });
  });

  it('returns 503 when staff env is missing and does not accept a digest as a session', async () => {
    await withStore(async (store) => {
      expect(await loginStaff('ada', PASSWORD, {}, store)).toEqual({ ok: false, status: 503 });
      expect(await loginStaff('ada', PASSWORD, { STAFF_USERNAME: 'ada' }, store)).toEqual({ ok: false, status: 503 });
      expect(await loginStaff('ada', PASSWORD, { STAFF_CREDENTIAL_SHA256: 'not-a-hash' }, store)).toEqual({ ok: false, status: 503 });
      expect(await sessionIsValid(sha256hex('ada:secret'), {}, store)).toBe(false);
    });
  });

  it('uses the password pair when the credential hash is not 64 hex characters', async () => {
    const env: StaffEnv = {
      STAFF_CREDENTIAL_SHA256: 'zz',
      STAFF_USERNAME: 'ada',
      STAFF_PASSWORD: PASSWORD,
    };
    await withStore(async (store) => {
      const login = await loginStaff('ada', PASSWORD, env, store);
      expect(login.ok).toBe(true);
      if (!login.ok) return;
      expect(login.token).not.toBe(sha256hex('ada:secret'));
      expect(await sessionIsValid(login.token, env, store)).toBe(true);
    });
  });

  it('sets an httpOnly expiring cookie and sets secure only in production', () => {
    const token = 'opaque-session-token';
    const production = staffSessionCookie(token, true);
    const development = staffSessionCookie(token, false);
    expect(production).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/staff',
      maxAge: STAFF_SESSION_MAX_AGE,
      value: token,
    });
    expect(development.httpOnly).toBe(true);
    expect(development.secure).toBe(false);
    expect(development.maxAge).toBe(STAFF_SESSION_MAX_AGE);
    expect(clearStaffSessionCookie(true)).toMatchObject({
      httpOnly: true,
      secure: true,
      value: '',
      maxAge: 0,
      path: '/staff',
    });
  });
});
