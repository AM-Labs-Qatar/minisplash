import { mkdtemp, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@libsql/client';
import { expect, it } from 'vitest';
import { assertAppDatabase, enforceAppDatabase, EnvironmentGuardError, type GuardCode } from './env-guard';

const remote = 'libsql://club.example.turso.io?authToken=super-secret-token';
const token = 'super-secret-token';

function thrown(run: () => void): EnvironmentGuardError {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(EnvironmentGuardError);
    return error as EnvironmentGuardError;
  }
  throw new Error('expected EnvironmentGuardError');
}

function expectCode(run: () => void, code: GuardCode): EnvironmentGuardError {
  const error = thrown(run);
  expect(error.code).toBe(code);
  expect(error.message).not.toContain(remote);
  expect(error.message).not.toContain(token);
  return error;
}

it('rejects a missing or unknown APP_ENV', () => {
  expectCode(() => assertAppDatabase({ appEnv: undefined, databaseUrl: undefined }), 'APP_ENV_MISSING');
  expectCode(() => assertAppDatabase({ appEnv: '   ', databaseUrl: undefined }), 'APP_ENV_MISSING');
  for (const appEnv of ['local', 'preview', 'production', 'development']) {
    expectCode(() => assertAppDatabase({ appEnv, databaseUrl: undefined }), 'APP_ENV_INVALID');
  }
});

it('allows dev to use memory', () => {
  expect(() => assertAppDatabase({ appEnv: 'dev', databaseUrl: undefined })).not.toThrow();
  expect(() => assertAppDatabase({ appEnv: 'dev', databaseUrl: '   ' })).not.toThrow();
});

it('refuses prod memory and file databases', () => {
  expectCode(() => assertAppDatabase({ appEnv: 'prod', databaseUrl: undefined }), 'DATABASE_KIND_MISMATCH');
  expectCode(() => assertAppDatabase({ appEnv: 'prod', databaseUrl: 'file:/tmp/club.db' }), 'DATABASE_KIND_MISMATCH');
});

it('refuses a dev database whose marker is prod', () => {
  const error = expectCode(
    () => assertAppDatabase({ appEnv: 'dev', databaseUrl: remote, marker: 'prod' }),
    'ENV_MARKER_MISMATCH',
  );
  expect(error.message).toContain('club.example.turso.io');
});

it('refuses a prod database whose marker is dev', () => {
  expectCode(
    () => assertAppDatabase({ appEnv: 'prod', databaseUrl: remote, marker: 'dev' }),
    'ENV_MARKER_MISMATCH',
  );
});

it('allows a dev remote database whose marker is dev', () => {
  expect(() => assertAppDatabase({ appEnv: 'dev', databaseUrl: remote, marker: 'dev' })).not.toThrow();
});

it('allows a prod remote database whose marker is prod', () => {
  expect(() => assertAppDatabase({ appEnv: 'prod', databaseUrl: remote, marker: 'prod' })).not.toThrow();
});

it('refuses a remote database with no marker row', () => {
  expectCode(() => assertAppDatabase({ appEnv: 'dev', databaseUrl: remote, marker: null }), 'ENV_MARKER_MISSING');
  expectCode(() => assertAppDatabase({ appEnv: 'prod', databaseUrl: remote, marker: null }), 'ENV_MARKER_MISSING');
});

it('allows a dev file database with no marker table and leaves its schema unchanged', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'minisplash-marker-'));
  const url = `file:${join(dir, 'club.db')}`;
  try {
    await enforceAppDatabase({ ...process.env, APP_ENV: 'dev', TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: '' });
    const client = createClient({ url });
    try {
      const result = await client.execute("SELECT name FROM sqlite_master WHERE name = 'env_marker'");
      expect(result.rows).toHaveLength(0);
    } finally {
      client.close();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it('accepts a dev file database that has a dev marker row', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'minisplash-marker-'));
  const url = `file:${join(dir, 'club.db')}`;
  const schema = readFileSync(join(process.cwd(), 'lib/infrastructure/store/schema.sql'), 'utf8');
  const statement = schema.match(/CREATE TABLE IF NOT EXISTS env_marker \([^;]*\);/)?.[0];
  if (!statement) throw new Error('env_marker statement missing');
  const client = createClient({ url });
  try {
    await client.execute(statement.replace(/;\s*$/, ''));
    await client.execute("INSERT INTO env_marker (id, environment) VALUES (1, 'dev')");
  } finally {
    client.close();
  }
  try {
    await enforceAppDatabase({ ...process.env, APP_ENV: 'dev', TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: '' });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
