import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { today } from '../../domain/booking';
import { createMemoryStore } from './memory-store';
import { createTursoStore } from './turso-store';
import { publicState, StaleVersionError, StoreError, type BookingRequest, type ClubState, type ClubStore } from './types';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const libsqlMarker = '@' + 'libsql/client';

function futureDate(days = 40): string {
  const [year, month, day] = today().split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function party(total = 1250): BookingRequest {
  return {
    id: 'MS-AABBCCDDEE',
    packageId: 'mini',
    date: futureDate(),
    total,
    draft: {
      name: ['Sara'],
      location: ['87'],
      house: ['8'], zone: ['54'], termsAccepted:['yes'], policyVersion:['minisplash-customer-policy-v1'],
      tel: ['+974 5555 1234'],
      email: ['sara@example.com'],
      area: ['West Bay'],
      pin: ['25.285447,51.531040'],
    },
  };
}

function openers(): Array<[string, () => ClubStore]> {
  return [
    ['memory', () => createMemoryStore()],
    ['turso file', () => createTursoStore({ TURSO_DATABASE_URL: 'file::memory:' })],
  ];
}

for (const [name, open] of openers()) {
  describe(name, () => {
    it('seeds an empty database from the catalog at version 1', async () => {
      const store = open();
      try {
        const first = await store.load();
        const second = await store.load();
        expect(first.state.packages.map((pkg) => pkg.id)).toEqual(['mini', 'lets', 'max', 'custom']);
        expect(first.version).toBe(1);
        expect(second.version).toBe(1);
        expect(second.state.bookings).toEqual([]);
      } finally {
        store.close();
      }
    });

    it('accepts a matching version and rejects a stale one', async () => {
      const store = open();
      try {
        const loaded = await store.load();
        const next: ClubState = { ...loaded.state, blocks: [{ date: '2026-12-24' }] };
        const saved = await store.save(loaded.version, next);
        expect(saved.version).toBe(2);
        expect(saved.state.blocks).toEqual([{ date: '2026-12-24' }]);
        await expect(store.save(loaded.version, loaded.state)).rejects.toBeInstanceOf(StaleVersionError);
        const current = await store.load();
        expect(current.version).toBe(2);
        expect(current.state.blocks).toEqual([{ date: '2026-12-24' }]);
        const again = await store.save(current.version, current.state);
        expect(again.version).toBe(3);
      } finally {
        store.close();
      }
    });

    it('lets one of two writers win on the same version', async () => {
      const store = open();
      try {
        const loaded = await store.load();
        const left: ClubState = { ...loaded.state, blocks: [{ date: '2026-12-01' }] };
        const right: ClubState = { ...loaded.state, blocks: [{ date: '2026-12-02' }] };
        const results = await Promise.allSettled([store.save(loaded.version, left), store.save(loaded.version, right)]);
        const won = results.filter((result) => result.status === 'fulfilled');
        const lost = results.filter((result) => result.status === 'rejected');
        expect(won).toHaveLength(1);
        expect(lost).toHaveLength(1);
        expect(lost[0]?.status === 'rejected' && lost[0].reason).toBeInstanceOf(StaleVersionError);
        const after = await store.load();
        expect(after.version).toBe(loaded.version + 1);
        expect([left.blocks, right.blocks]).toContainEqual(after.state.blocks);
      } finally {
        store.close();
      }
    });

    it('keeps a booking private and replays the same id without a second row', async () => {
      const store = open();
      try {
        const loaded = await store.load();
        const booked = await store.book(loaded.version, party());
        expect(booked.receipt).toEqual({
          id: 'MS-AABBCCDDEE',
          packageName: 'Mini Play',
          date: futureDate(),
          quote: 1250,
          payment: 'Simulated',
        });
        expect(booked.state.bookings).toHaveLength(1);
        expect(booked.state.bookings[0]?.name).toBe('Sara');
        expect(booked.state.bookings[0]?.tel).toBe('+974 55551234');
        const view = JSON.stringify(publicState(booked.state));
        expect(view).not.toContain('Sara');
        expect(view).not.toContain('+974 5555 1234');
        expect(view).not.toContain('sara@example.com');
        const replay = await store.book(loaded.version, party());
        expect(replay.version).toBe(booked.version);
        expect(replay.receipt).toEqual(booked.receipt);
        expect((await store.load()).state.bookings).toHaveLength(1);
      } finally {
        store.close();
      }
    });

    it('rejects a mismatched total without writing', async () => {
      const store = open();
      try {
        const loaded = await store.load();
        const rejected = store.book(loaded.version, party(1));
        await expect(rejected).rejects.toBeInstanceOf(StoreError);
        await expect(rejected).rejects.not.toBeInstanceOf(StaleVersionError);
        const after = await store.load();
        expect(after.version).toBe(1);
        expect(after.state.bookings).toEqual([]);
      } finally {
        store.close();
      }
    });

    it('closes a day and confirms a booking on the next version', async () => {
      const store = open();
      try {
        const loaded = await store.load();
        const date = futureDate();
        const closed = await store.setAvailability(loaded.version, {
          changes: [{
            date,
            before: { closed: false, packages: [], items: [] },
            after: { closed: true, packages: [], items: [] },
          }],
        });
        expect(closed.state.blocks).toEqual([{ date }]);
        await expect(store.setAvailability(loaded.version, {
          changes: [{
            date,
            before: { closed: false, packages: [], items: [] },
            after: { closed: false, packages: [], items: [] },
          }],
        })).rejects.toBeInstanceOf(StaleVersionError);
        const booked = await store.book(closed.version, { ...party(), id: 'MS-1122334455', date: futureDate(80) });
        const confirmed = await store.updateAdmin(booked.version, {
          packages: booked.state.packages,
          custom: booked.state.custom,
          bookings: [{ id: 'MS-1122334455', status: 'Confirmed' }],
        });
        expect(confirmed.state.bookings[0]?.status).toBe('Confirmed');
        expect(confirmed.state.bookings[0]?.tel).toBe('+974 55551234');
        expect(JSON.stringify(publicState(confirmed.state))).not.toContain('+974 5555 1234');
      } finally {
        store.close();
      }
    });
  });
}

describe('public club view', () => {
  it('drops name and tel and cancelled rows', () => {
    const state: ClubState = {
      packages: [],
      custom: {
        basics: [],
        features: [],
        seating: [],
        service: 100,
        inside: 100,
        outside: 150,
        games: 500,
        chair: 25,
      },
      blocks: [],
      daily: {},
      bookings: [
        {
          id: 'MS-AABBCCDDEE',
          date: '2026-12-01',
          packageId: 'mini',
          status: 'Requested',
          items: ['slide'],
          name: 'Nora',
          tel: '+97455550999',
          email: 'nora@example.com',
        },
        {
          id: 'MS-1122334455',
          date: '2026-12-02',
          packageId: 'lets',
          status: 'Cancelled',
          items: ['pool'],
          name: 'Hidden',
          tel: '+97455550000',
        },
      ],
    };
    const view = publicState(state);
    expect(view.bookings).toEqual([{ date: '2026-12-01', items: ['slide'] }]);
    const text = JSON.stringify(view);
    expect(text).not.toContain('Nora');
    expect(text).not.toContain('+97455550999');
    expect(text).not.toContain('Hidden');
    expect(text).not.toContain('+97455550000');
  });
});

describe('turso env', () => {
  it('refuses a remote database without the token', () => {
    expect(() => createTursoStore({})).toThrow(StoreError);
    expect(() => createTursoStore({ TURSO_DATABASE_URL: 'libsql://example.turso.io' })).toThrow(StoreError);
  });
});

describe('store boundary', () => {
  it('reads the club schema from a filesystem path', () => {
    const source = readFileSync(join(root, 'lib/infrastructure/store/document-store.ts'), 'utf8');
    expect(source).toContain("join(process.cwd(), 'lib/infrastructure/store/schema.sql')");
    expect(source).not.toContain('new URL');
  });

  it('keeps the libsql import in the turso adapter', () => {
    const importFrom = new RegExp(`from\\s+['"]${libsqlMarker.replace('/', '\\/')}['"]`);
    const hits = sourceFiles(root).filter((file) => importFrom.test(readFileSync(file, 'utf8')));
    expect(hits.map((file) => relative(root, file))).toEqual(['lib/infrastructure/store/turso-store.ts']);
  });

  it('lists only placeholder Turso env values', () => {
    const example = readFileSync(join(root, '.env.example'), 'utf8');
    expect(example).toContain('TURSO_DATABASE_URL=');
    expect(example).toContain('TURSO_AUTH_TOKEN=');
    expect(example).not.toMatch(/eyJ[A-Za-z0-9_-]{20,}/);
    const appHits = sourceFiles(join(root, 'app')).filter((file) => readFileSync(file, 'utf8').includes(libsqlMarker));
    expect(appHits).toEqual([]);
  });
});

function sourceFiles(dir: string): string[] {
  if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) return [];
  const found: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name === '.git') continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) found.push(...sourceFiles(path));
    else if (/\.(ts|tsx|js|mjs|cjs)$/.test(name)) found.push(path);
  }
  return found;
}
