import { databaseHost, databaseKind, type DatabaseKind } from './database-url';
import { readEnvMarker } from './store/turso-store';

export type AppEnv = 'dev' | 'prod';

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

export type AssertAppDatabaseInput = {
  appEnv: string | undefined;
  databaseUrl?: string | undefined;
  /** Omitted until the row is read. Null means the read found no row. */
  marker?: string | null;
};

export function assertAppDatabase(input: AssertAppDatabaseInput): void {
  const appEnv = parseAppEnv(input.appEnv);
  const kind = databaseKind(input.databaseUrl);
  const host = databaseHost(input.databaseUrl);
  const marker = input.marker;

  if (typeof marker === 'string' && marker !== appEnv) {
    throw new EnvironmentGuardError(
      'ENV_MARKER_MISMATCH',
      `APP_ENV ${appEnv} does not match the ${markerLabel(marker)} marker at ${host}.`,
    );
  }
  if (appEnv === 'prod' && kind !== 'remote') {
    throw new EnvironmentGuardError('DATABASE_KIND_MISMATCH', 'APP_ENV prod requires a remote database.');
  }
  if (kind === 'unknown') {
    throw new EnvironmentGuardError('DATABASE_KIND_MISMATCH', 'APP_ENV dev cannot use this database.');
  }
  if (marker === undefined) return;
  if (kind === 'remote' && marker === null) {
    throw new EnvironmentGuardError('ENV_MARKER_MISSING', `The database at ${host} has no environment marker.`);
  }
}

export async function enforceAppDatabase(env: NodeJS.ProcessEnv = process.env): Promise<void> {
  assertAppDatabase({ appEnv: env.APP_ENV, databaseUrl: env.TURSO_DATABASE_URL });
  const appEnv = env.APP_ENV?.trim();
  const kind = databaseKind(env.TURSO_DATABASE_URL);
  if (!needsMarker(appEnv, kind)) return;
  const url = env.TURSO_DATABASE_URL?.trim() ?? '';
  const token = env.TURSO_AUTH_TOKEN?.trim();
  const read = await readEnvMarker(url, token || undefined);
  if (!read.ok) {
    throw new EnvironmentGuardError('ENV_MARKER_UNREADABLE', `Could not read the environment marker at ${read.host}.`);
  }
  assertAppDatabase({ appEnv: env.APP_ENV, databaseUrl: env.TURSO_DATABASE_URL, marker: read.marker });
}

/** Demo data and the demo gateway exist for APP_ENV dev only. Prod fails loudly instead of falling back. */
export function assertDemoAllowed(env: NodeJS.ProcessEnv = process.env): void {
  if (env.APP_ENV?.trim() === 'prod') {
    throw new EnvironmentGuardError('DEMO_IN_PROD', 'APP_ENV prod refuses demo data and the demo gateway.');
  }
}

function parseAppEnv(value: string | undefined): AppEnv {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) throw new EnvironmentGuardError('APP_ENV_MISSING', 'APP_ENV is required.');
  if (trimmed === 'dev' || trimmed === 'prod') return trimmed;
  throw new EnvironmentGuardError('APP_ENV_INVALID', 'APP_ENV must be dev or prod.');
}

function needsMarker(appEnv: string | undefined, kind: DatabaseKind): boolean {
  if (appEnv === 'dev') return kind === 'file' || kind === 'remote';
  return appEnv === 'prod' && kind === 'remote';
}

function markerLabel(marker: string): string {
  return marker === 'dev' || marker === 'prod' ? marker : 'unknown';
}
