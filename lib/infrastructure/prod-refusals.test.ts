import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EnvironmentGuardError } from './env-guard';
import { loadRequestClub, sharedClubStore } from './store/load-public';
import { createMemoryStore } from './store/memory-store';
import { paymentGateway, PaymentConfigError } from '../payments';
import { demoGateway } from '../payments/demo-gateway';
import { applyDemoStockHeadroom } from '../operations/catalog-stock';
import { ensureDemoRequest } from '../staff/desk';
import { ensureLocalStaffDemo } from '../staff/local-demo';

// APP_ENV=prod must fail loudly, never fall back to the in-memory store, the
// demo gateway or demo data.
const club = globalThis as typeof globalThis & { __minisplashClub?: unknown };

function prodWithoutTurso() {
  vi.stubEnv('APP_ENV', 'prod');
  vi.stubEnv('TURSO_DATABASE_URL', '');
  vi.stubEnv('TURSO_AUTH_TOKEN', '');
}

function guardCode(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(EnvironmentGuardError);
    return (error as EnvironmentGuardError).code;
  }
  throw new Error('expected EnvironmentGuardError');
}

beforeEach(() => { delete club.__minisplashClub; });
afterEach(() => { vi.unstubAllEnvs(); delete club.__minisplashClub; });

it('refuses to open or serve the in-memory store when TURSO_DATABASE_URL is unset', async () => {
  prodWithoutTurso();
  expect(guardCode(() => sharedClubStore())).toBe('DATABASE_KIND_MISMATCH');
  await expect(loadRequestClub()).rejects.toMatchObject({ code: 'DATABASE_KIND_MISMATCH' });
  expect(club.__minisplashClub).toBeUndefined();
});

it('refuses the demo gateway', () => {
  prodWithoutTurso();
  expect(guardCode(() => demoGateway())).toBe('DEMO_IN_PROD');
  let provider: string | undefined;
  try {
    provider = paymentGateway().provider;
  } catch (error) {
    expect(error).toBeInstanceOf(PaymentConfigError);
  }
  expect(provider).not.toBe('demo');
});

it('refuses demo data: demo bookings, demo stock headroom and the local crew logins', async () => {
  vi.stubEnv('APP_ENV', 'dev');
  const store = createMemoryStore(true);
  const state = structuredClone((await store.load()).state);
  prodWithoutTurso();
  await expect(ensureDemoRequest(store)).rejects.toMatchObject({ code: 'DEMO_IN_PROD' });
  expect(guardCode(() => applyDemoStockHeadroom(state))).toBe('DEMO_IN_PROD');
  vi.stubEnv('NODE_ENV', 'development');
  expect(guardCode(() => ensureLocalStaffDemo())).toBe('DATABASE_KIND_MISMATCH');
});

it('still allows all three in dev', async () => {
  vi.stubEnv('APP_ENV', 'dev');
  vi.stubEnv('TURSO_DATABASE_URL', '');
  expect(demoGateway().provider).toBe('demo');
  expect(paymentGateway().provider).toBe('demo');
  await expect(ensureDemoRequest(createMemoryStore(true))).resolves.toBeUndefined();
});
