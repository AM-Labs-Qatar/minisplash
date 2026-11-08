import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { freshState } from '../domain';
import { applyAdmin, applyAvailability, applyBooking } from './commands';
import {
  assertVersion,
  parseClubState,
  StaleVersionError,
  StoreError,
  type AdminRequest,
  type AvailabilityRequest,
  type BookingRequest,
  type BookedClub,
  type ClubSnapshot,
  type ClubState,
  type ClubStore,
} from './types';

const schemaSql = readFileSync(join(process.cwd(), 'lib/store/schema.sql'), 'utf8');

export type SqlValue = string | number | bigint | null;

export type SqlTx = {
  get(sql: string, args?: readonly SqlValue[]): Promise<Record<string, unknown> | undefined>;
  run(sql: string, args?: readonly SqlValue[]): Promise<number>;
};

export type SqlDriver = {
  migrate(sql: string): Promise<void>;
  transaction<T>(run: (tx: SqlTx) => Promise<T>): Promise<T>;
  close(): void;
};

export function createDocumentStore(driver: SqlDriver): ClubStore {
  const ready = driver.migrate(schemaSql);
  let tail: Promise<void> = Promise.resolve();

  function inTx<T>(run: (tx: SqlTx) => Promise<T>): Promise<T> {
    const result = tail.then(async () => {
      await ready;
      return driver.transaction(run);
    });
    tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  return {
    async load(): Promise<ClubSnapshot> {
      return inTx(readOrSeed);
    },
    async save(expectedVersion: number, state: ClubState): Promise<ClubSnapshot> {
      assertVersion(expectedVersion);
      const next = copyState(state);
      return inTx(async (tx) => {
        const current = await readOrSeed(tx);
        if (current.version !== expectedVersion) throw new StaleVersionError();
        await persist(tx, expectedVersion, next);
        return { state: next, version: expectedVersion + 1 };
      });
    },
    async book(expectedVersion: number, input: BookingRequest): Promise<BookedClub> {
      assertVersion(expectedVersion);
      return inTx(async (tx) => {
        const current = await readOrSeed(tx);
        const outcome = applyBooking(current.state, input);
        if (!outcome.changed) return { state: current.state, version: current.version, receipt: outcome.receipt };
        if (current.version !== expectedVersion) throw new StaleVersionError();
        await persist(tx, expectedVersion, outcome.state);
        return { state: outcome.state, version: expectedVersion + 1, receipt: outcome.receipt };
      });
    },
    async setAvailability(expectedVersion: number, input: AvailabilityRequest): Promise<ClubSnapshot> {
      return replace(expectedVersion, (state) => applyAvailability(state, input));
    },
    async updateAdmin(expectedVersion: number, input: AdminRequest): Promise<ClubSnapshot> {
      return replace(expectedVersion, (state) => applyAdmin(state, input));
    },
    close(): void {
      driver.close();
    },
  };

  async function replace(expectedVersion: number, change: (state: ClubState) => ClubState): Promise<ClubSnapshot> {
    assertVersion(expectedVersion);
    return inTx(async (tx) => {
      const current = await readOrSeed(tx);
      if (current.version !== expectedVersion) throw new StaleVersionError();
      const next = change(current.state);
      await persist(tx, expectedVersion, next);
      return { state: next, version: expectedVersion + 1 };
    });
  }
}

async function readOrSeed(tx: SqlTx): Promise<ClubSnapshot> {
  const meta = await tx.get('SELECT version FROM meta WHERE id = 1');
  const doc = await tx.get('SELECT body FROM club_document WHERE id = 1');
  if (!meta && !doc) {
    const state = freshState();
    await tx.run('INSERT INTO meta (id, version) VALUES (1, 1)');
    await tx.run('INSERT INTO club_document (id, body) VALUES (1, ?)', [JSON.stringify(state)]);
    return { state, version: 1 };
  }
  if (!meta || !doc || typeof doc.body !== 'string') throw new StoreError('Stored club state is unreadable.', 500);
  let parsed: unknown;
  try {
    parsed = JSON.parse(doc.body);
  } catch {
    throw new StoreError('Stored club state is unreadable.', 500);
  }
  return { state: parseClubState(parsed), version: readVersion(meta.version) };
}

async function persist(tx: SqlTx, expectedVersion: number, state: ClubState): Promise<void> {
  const versionChanges = await tx.run('UPDATE meta SET version = version + 1 WHERE id = 1 AND version = ?', [expectedVersion]);
  if (versionChanges !== 1) throw new StaleVersionError();
  await tx.run('UPDATE club_document SET body = ? WHERE id = 1', [JSON.stringify(state)]);
}

function copyState(state: ClubState): ClubState {
  try {
    return parseClubState(JSON.parse(JSON.stringify(state)));
  } catch (error) {
    if (error instanceof StoreError) throw error;
    throw new StoreError('Invalid club state.', 400);
  }
}

function readVersion(value: unknown): number {
  const version = typeof value === 'bigint' ? Number(value) : value;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new StoreError('Stored club version is unreadable.', 500);
  }
  return version;
}
