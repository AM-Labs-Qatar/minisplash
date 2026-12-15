import { describe, expect, it } from 'vitest';
import { createMemoryStore } from '../store/memory-store';
import { createTursoStore } from '../store/turso-store';
import type { ClubStore } from '../store/types';
import {
  clientIp,
  IP_FAILURE_LIMIT,
  judgeStaffSignIn,
  LOGIN_WINDOW_MS,
  USERNAME_FAILURE_LIMIT,
} from './login-limit';
import type { StaffEnv } from './staff';
import { testPassword } from '../../testing/credentials';

const PASSWORD = testPassword();

const env: StaffEnv = { STAFF_USERNAME: 'ada', STAFF_PASSWORD: PASSWORD };
const start = 1_700_000_000_000;

function openers(): Array<[string, () => ClubStore]> {
  return [
    ['memory', () => createMemoryStore()],
    ['turso file', () => createTursoStore({ TURSO_DATABASE_URL: 'file::memory:' })],
  ];
}

for (const [name, open] of openers()) {
  describe(name, () => {
    it('locks a username after repeated failures, then allows a later success', async () => {
      const store = open();
      try {
        for (let attempt = 0; attempt < USERNAME_FAILURE_LIMIT - 1; attempt += 1) {
          expect(await judgeStaffSignIn(store, 'ada', 'nope', '', env, start)).toEqual({ ok: false, status: 401 });
        }
        expect(await judgeStaffSignIn(store, 'ada', 'nope', '', env, start)).toEqual({ ok: false, status: 429 });
        expect(await judgeStaffSignIn(store, 'ada', PASSWORD, '', env, start)).toEqual({ ok: false, status: 429 });
        const later = await judgeStaffSignIn(store, 'ada', PASSWORD, '', env, start + LOGIN_WINDOW_MS);
        expect(later.ok).toBe(true);
      } finally {
        store.close();
      }
    });

    it('does not count missing staff configuration toward the lockout', async () => {
      const store = open();
      try {
        for (let attempt = 0; attempt < USERNAME_FAILURE_LIMIT; attempt += 1) {
          expect(await judgeStaffSignIn(store, 'ada', PASSWORD, '203.0.113.8', {}, start)).toEqual({ ok: false, status: 503 });
        }
        expect(await judgeStaffSignIn(store, 'ada', 'nope', '203.0.113.8', env, start)).toEqual({ ok: false, status: 401 });
      } finally {
        store.close();
      }
    });
  });
}

describe('staff login lockout', () => {
  it('locks an address after many failures and clears that count on success', async () => {
    const store = createMemoryStore();
    try {
      for (let attempt = 0; attempt < IP_FAILURE_LIMIT - 1; attempt += 1) {
        expect(await judgeStaffSignIn(store, `user${attempt}`, 'nope', '203.0.113.9', env, start)).toEqual({ ok: false, status: 401 });
      }
      expect(await judgeStaffSignIn(store, 'last', 'nope', '203.0.113.9', env, start)).toEqual({ ok: false, status: 429 });
      expect(await judgeStaffSignIn(store, 'ada', PASSWORD, '203.0.113.9', env, start)).toEqual({ ok: false, status: 429 });
      const otherAddress = await judgeStaffSignIn(store, 'ada', PASSWORD, '198.51.100.10', env, start);
      expect(otherAddress.ok).toBe(true);
      for (let attempt = 0; attempt < USERNAME_FAILURE_LIMIT - 1; attempt += 1) {
        expect(await judgeStaffSignIn(store, 'ada', 'nope', '198.51.100.10', env, start)).toEqual({ ok: false, status: 401 });
      }
    } finally {
      store.close();
    }
  });

  it('reads a client address from the first forwarded hop', () => {
    expect(clientIp('203.0.113.5, 10.0.0.1', null)).toBe('203.0.113.5');
    expect(clientIp('not-an-ip', '198.51.100.20')).toBe('198.51.100.20');
    expect(clientIp('999.1.1.1', '2001:db8::1')).toBe('2001:db8::1');
    expect(clientIp('nope', 'also-nope')).toBe('');
  });
});
