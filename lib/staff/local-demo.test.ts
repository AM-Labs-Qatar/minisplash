import { afterEach, expect, it, vi } from 'vitest';
import { ensureLocalStaffDemo } from './local-demo';
import { sharedClubStore } from '../infrastructure/store/load-public';
import { loginStaff, staffSessionIdentity } from '../infrastructure/auth/staff';
import { assignedTo } from './roles';

afterEach(() => vi.unstubAllEnvs());

it('seeds local crew logins and assigned bookings once, with real role identities', async () => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('TURSO_DATABASE_URL', '');
  await Promise.all([ensureLocalStaffDemo(), ensureLocalStaffDemo()]);
  const store = sharedClubStore();
  const before = await store.load();
  await ensureLocalStaffDemo();
  expect((await store.load()).version).toBe(before.version);
  for (const [username, role] of [['setup', 'setup-team'], ['supervisor', 'event-supervisor']]) {
    const login = await loginStaff(username!, 'minisplash-demo', {}, store);
    expect(login.ok).toBe(true);
    if (!login.ok) throw new Error('Demo login failed');
    const identity = await staffSessionIdentity(login.token, {}, store);
    expect(identity?.role).toBe(role);
    expect(before.state.bookings.filter(booking => assignedTo(booking, identity!))).toHaveLength(2);
  }
});
