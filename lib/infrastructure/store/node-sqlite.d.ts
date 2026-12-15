declare module 'node:sqlite' {
  export class DatabaseSync {
    constructor(path: string);
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
    close(): void;
  }

  export class StatementSync {
    get(...args: ReadonlyArray<string | number | bigint | null>): Record<string, unknown> | undefined;
    all(...args: ReadonlyArray<string | number | bigint | null>): Record<string, unknown>[];
    run(...args: ReadonlyArray<string | number | bigint | null>): { changes: number | bigint };
  }
}
