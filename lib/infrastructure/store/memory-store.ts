/// <reference path="./node-sqlite.d.ts" />
import { DatabaseSync } from 'node:sqlite';
import { createDocumentStore, type SqlDriver, type SqlTx, type SqlValue } from './document-store';
import type { ClubStore } from './types';

export function createMemoryStore(catalogInventory = false): ClubStore {
  return createDocumentStore(new NodeSqliteDriver(new DatabaseSync(':memory:')), catalogInventory);
}

class NodeSqliteDriver implements SqlDriver {
  constructor(private readonly db: DatabaseSync) {}

  async migrate(sql: string): Promise<void> {
    this.db.exec(sql);
  }

  async transaction<T>(run: (tx: SqlTx) => Promise<T>): Promise<T> {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const value = await run(new NodeSqliteTx(this.db));
      this.db.exec('COMMIT');
      return value;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  close(): void {
    this.db.close();
  }
}

class NodeSqliteTx implements SqlTx {
  constructor(private readonly db: DatabaseSync) {}

  async get(sql: string, args: readonly SqlValue[] = []): Promise<Record<string, unknown> | undefined> {
    return this.db.prepare(sql).get(...args);
  }

  async all(sql: string, args: readonly SqlValue[] = []): Promise<Record<string, unknown>[]> {
    return this.db.prepare(sql).all(...args);
  }

  async run(sql: string, args: readonly SqlValue[] = []): Promise<number> {
    return Number(this.db.prepare(sql).run(...args).changes);
  }
}
