import { hashStaffPassword } from './accounts';
import { ensureDemoRequest } from './desk';
import { loadRequestClub, sharedClubStore } from '../infrastructure/store/load-public';
import type { ClubStore } from '../infrastructure/store/types';

const ready = new WeakMap<ClubStore, Promise<void>>();
/** The local demo crew password. It comes only from MINISPLASH_DEMO_PASSWORD and is never logged. */
export function localDemoPassword(): string {
  const configured = process.env.MINISPLASH_DEMO_PASSWORD?.trim();
  if (configured) return configured;
  throw new Error('Set MINISPLASH_DEMO_PASSWORD in .env.local to sign in to the local staff demo, then restart npm run dev.');
}

export function ensureLocalStaffDemo(): Promise<void> {
  if (process.env.NODE_ENV !== 'development' || process.env.TURSO_DATABASE_URL?.trim()) return Promise.resolve();
  const store = sharedClubStore();
  let pending = ready.get(store);
  if (!pending) {
    pending = (async () => {
      await loadRequestClub();
      await ensureDemoRequest(store);
      const snapshot = await store.load();
      const state = structuredClone(snapshot.state);
      const passwordHash = await hashStaffPassword(localDemoPassword());
      state.staffUsers ??= [];
      let changed = false;
      for (const [id, username, name, role] of [
        ['local-demo-setup', 'setup', 'Demo Setup', 'setup-team'],
        ['local-demo-supervisor', 'supervisor', 'Demo Supervisor', 'event-supervisor'],
      ] as const) {
        if (!state.staffUsers.some(user => user.username === username)) {
          changed = true;
          state.staffUsers.push({ id, username, name, role, passwordHash, enabled: true, revision: 'demo-v1', createdAt: new Date().toISOString() });
        }
      }
      const setup = state.staffUsers.find(user => user.id === 'local-demo-setup');
      const supervisor = state.staffUsers.find(user => user.id === 'local-demo-supervisor');
      for (const booking of state.bookings) {
        if (!['MS-BBB2220002', 'MS-EEE5550005'].includes(booking.id) || booking.crew) continue;
        changed = true;
        booking.crew = { setup: setup ? [setup.id] : [], supervisors: supervisor ? [supervisor.id] : [] };
      }
      if (changed) await store.save(snapshot.version, state);
    })().catch(error => { ready.delete(store); throw error; });
    ready.set(store, pending);
  }
  return pending;
}
