import { afterEach, expect, it, vi } from 'vitest';
import { ensureLocalStaffDemo, localDemoPassword } from './local-demo';
import { testPassword } from '../testing/credentials';
import { sharedClubStore } from '../infrastructure/store/load-public';
import { loginStaff, staffSessionIdentity } from '../infrastructure/auth/staff';
import { assignedTo } from './roles';

afterEach(() => vi.unstubAllEnvs());

it('seeds local crew logins and assigned bookings once, with real role identities', async () => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('TURSO_DATABASE_URL', '');
  vi.stubEnv('MINISPLASH_DEMO_PASSWORD', testPassword());
  await Promise.all([ensureLocalStaffDemo(), ensureLocalStaffDemo()]);
  const store = sharedClubStore();
  const before = await store.load();
  await ensureLocalStaffDemo();
  expect((await store.load()).version).toBe(before.version);
  for (const [username, role] of [['setup', 'setup-team'], ['supervisor', 'event-supervisor']]) {
    const login = await loginStaff(username!, localDemoPassword(), {}, store);
    expect(login.ok).toBe(true);
    if (!login.ok) throw new Error('Demo login failed');
    const identity = await staffSessionIdentity(login.token, {}, store);
    expect(identity?.role).toBe(role);
    expect(before.state.bookings.filter(booking => assignedTo(booking, identity!))).toHaveLength(2);
  }
});

it('refuses to seed demo logins without MINISPLASH_DEMO_PASSWORD and never logs a password', async () => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('TURSO_DATABASE_URL', '');
  vi.stubEnv('MINISPLASH_DEMO_PASSWORD', '');
  const logged = [vi.spyOn(console, 'warn'), vi.spyOn(console, 'log'), vi.spyOn(console, 'info'), vi.spyOn(console, 'error')];
  try {
    expect(() => localDemoPassword()).toThrow('Set MINISPLASH_DEMO_PASSWORD');
    for (const spy of logged) expect(spy).not.toHaveBeenCalled();
  } finally {
    for (const spy of logged) spy.mockRestore();
  }
});

it('keeps demo logins working when a reload brings a new MINISPLASH_DEMO_PASSWORD', async () => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('TURSO_DATABASE_URL', '');
  vi.stubEnv('MINISPLASH_DEMO_PASSWORD', testPassword());
  await ensureLocalStaffDemo();
  const changed = testPassword();
  vi.stubEnv('MINISPLASH_DEMO_PASSWORD', changed);
  vi.resetModules();
  const reloaded = await import('./local-demo');
  await reloaded.ensureLocalStaffDemo();
  for (const username of ['setup', 'supervisor']) {
    expect((await loginStaff(username, changed, {}, sharedClubStore())).ok).toBe(true);
  }
});
