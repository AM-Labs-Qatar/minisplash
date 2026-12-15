import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { clearTimeout, setTimeout as startTimer } from 'node:timers';
import { setTimeout as delay } from 'node:timers/promises';
import { createClient, type Client, type Transaction } from '@libsql/client';
import { databaseHost } from '../database-url';
import { createDocumentStore, type SqlDriver, type SqlTx, type SqlValue } from './document-store';
import { StoreError, type ClubStore } from './types';

export function createTursoStore(env?: TursoEnv, catalogInventory = false): ClubStore {
  const source = env ?? process.env;
  const url = source.TURSO_DATABASE_URL?.trim() ?? '';
  const authToken = source.TURSO_AUTH_TOKEN?.trim() ?? '';
  if (!url) throw new StoreError('TURSO_DATABASE_URL is required.', 503);
  if (isRemote(url) && !authToken) throw new StoreError('TURSO_AUTH_TOKEN is required.', 503);
  const client = createClient({
    url,
    intMode: 'number',
    timeout: isRemote(url) ? 5000 : 0,
    ...(authToken ? { authToken } : {}),
  });
  return createDocumentStore(new LibsqlDriver(client, !isRemote(url)), catalogInventory);
}

type TursoEnv = {
  TURSO_DATABASE_URL?: string;
  TURSO_AUTH_TOKEN?: string;
};

function isRemote(url: string): boolean {
  return /^(libsql|https?|wss?):/i.test(url);
}

const MARKER_READ_MS = 5000;

export type MarkerRead = { ok: true; marker: string | null } | { ok: false; host: string };

export async function readEnvMarker(url: string, authToken?: string): Promise<MarkerRead> {
  const host = databaseHost(url);
  const remote = isRemote(url);
  const client = createClient({
    url,
    intMode: 'number',
    timeout: MARKER_READ_MS,
    ...(remote && authToken ? { authToken } : {}),
  });
  let timer: ReturnType<typeof startTimer> | undefined;
  const read = selectMarker(client);
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = startTimer(() => reject(new Error('timeout')), MARKER_READ_MS);
    });
    const marker = await Promise.race([read, timeout]);
    return { ok: true, marker };
  } catch {
    return { ok: false, host };
  } finally {
    if (timer) clearTimeout(timer);
    read.catch(() => undefined);
    try {
      client.close();
    } catch {
      // A failed close must not replace the read result.
    }
  }
}

async function selectMarker(client: Client): Promise<string | null> {
  const schema = readFileSync(join(process.cwd(), 'lib/infrastructure/store/schema.sql'), 'utf8');
  const statement = schema.match(/CREATE TABLE IF NOT EXISTS env_marker \([^;]*\);/);
  if (!statement) throw new Error('env_marker statement missing');
  await client.execute(statement[0].replace(/;\s*$/, ''));
  const result = await client.execute('SELECT environment FROM env_marker WHERE id = 1');
  const value = result.rows[0]?.environment;
  return value == null ? null : String(value);
}

class LibsqlDriver implements SqlDriver {
  constructor(private readonly client: Client, private readonly local: boolean) {}

  async migrate(sql: string): Promise<void> {
    if (this.local) await this.client.execute('PRAGMA journal_mode = WAL');
    await this.client.executeMultiple(sql);
  }

  async transaction<T>(run: (tx: SqlTx) => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        const transaction = await this.client.transaction('write');
        try {
          const value = await run(new LibsqlTx(transaction));
          await transaction.commit();
          return value;
        } finally {
          transaction.close();
        }
      } catch (error) {
        const busy = error instanceof Error && 'code' in error && error.code === 'SQLITE_BUSY';
        if (!busy) throw error;
        if (attempt >= 5) throw new StoreError('The database is busy. Retry this action.', 409);
        await delay(20 * (attempt + 1));
      }
    }
  }

  close(): void {
    this.client.close();
  }
}

class LibsqlTx implements SqlTx {
  constructor(private readonly transaction: Transaction) {}

  async get(sql: string, args: readonly SqlValue[] = []): Promise<Record<string, unknown> | undefined> {
    const rows = await this.all(sql, args);
    return rows[0];
  }

  async all(sql: string, args: readonly SqlValue[] = []): Promise<Record<string, unknown>[]> {
    const result = await this.transaction.execute({ sql, args: args.slice() });
    return result.rows.map((row) => {
      const record: Record<string, unknown> = {};
      for (const column of result.columns) record[column] = row[column];
      return record;
    });
  }

  async run(sql: string, args: readonly SqlValue[] = []): Promise<number> {
    const result = await this.transaction.execute({ sql, args: args.slice() });
    return result.rowsAffected;
  }
}
