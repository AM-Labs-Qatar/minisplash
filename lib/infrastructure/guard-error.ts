// Dependency-free so client-reachable modules (lib/staff/desk.ts,
// lib/operations/catalog-stock.ts) can use the demo guard. env-guard.ts
// re-exports all of it.
export const GUARD_CODES = [
  'APP_ENV_MISSING',
  'APP_ENV_INVALID',
  'DATABASE_KIND_MISMATCH',
  'ENV_MARKER_MISSING',
  'ENV_MARKER_MISMATCH',
  'ENV_MARKER_UNREADABLE',
  'DEMO_IN_PROD',
] as const;

export type GuardCode = (typeof GUARD_CODES)[number];

export class EnvironmentGuardError extends Error {
  readonly code: GuardCode;

  constructor(code: GuardCode, message: string) {
    super(message);
    this.name = 'EnvironmentGuardError';
    this.code = code;
  }
}

/** Demo data and the demo gateway exist for APP_ENV dev only. Prod fails loudly instead of falling back. */
export function assertDemoAllowed(env: NodeJS.ProcessEnv = process.env): void {
  if (env.APP_ENV?.trim() === 'prod') {
    throw new EnvironmentGuardError('DEMO_IN_PROD', 'APP_ENV prod refuses demo data and the demo gateway.');
  }
}
