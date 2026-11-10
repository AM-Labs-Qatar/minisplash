import { describe, expect, it } from 'vitest';
import { availability, today } from '../domain/booking';
import { createMemoryStore } from '../infrastructure/store/memory-store';
import { daySnapshot } from '../infrastructure/store/commands';
import { publicState, type BookingRequest } from '../infrastructure/store/types';
import {
  DASHBOARD_CONFLICT,
  ensureDemoRequest,
  saveAvailabilityChanges,
  saveBookingStatus,
  saveCustomEdit,
  savePackageEdit,
  STAFF_DEMO_BOOKING_ID,
  toggleHold,
} from './desk';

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

describe('staff desk writes', () => {
  it('seeds one demo request and leaves a second call unchanged', async () => {
    const store = createMemoryStore();
    try {
      await ensureDemoRequest(store);
      await ensureDemoRequest(store);
      const loaded = await store.load();
      expect(loaded.state.bookings.map((booking) => booking.id)).toEqual([STAFF_DEMO_BOOKING_ID]);
      expect(loaded.state.bookings[0]?.status).toBe('Requested');
      expect(publicState(loaded.state).bookings[0]?.items?.length).toBeGreaterThan(0);
    } finally {
      store.close();
    }
  });

  it('cancels a booking and frees its stock', async () => {
    const store = createMemoryStore();
    try {
      const loaded = await store.load();
      const date = futureDate();
      const booked = await store.book(loaded.version, party());
      expect(publicState(booked.state).bookings).toEqual([expect.objectContaining({ date })]);
      const cancelled = await saveBookingStatus(store, booked.version, 'MS-AABBCCDDEE', 'Cancelled');
      expect(cancelled.ok).toBe(true);
      const after = await store.load();
      expect(after.state.bookings[0]?.status).toBe('Cancelled');
      expect(publicState(after.state).bookings).toEqual([]);
      expect(availability(after.state, date)).toBe('Available');
      const again = await store.book(after.version, { ...party(), id: 'MS-1122334455' });
      expect(again.receipt.id).toBe('MS-1122334455');
      expect(publicState(again.state).bookings).toHaveLength(1);
    } finally {
      store.close();
    }
  });

  it('refuses to restore a cancelled booking when the day is closed', async () => {
    const store = createMemoryStore();
    try {
      const loaded = await store.load();
      const date = futureDate();
      const booked = await store.book(loaded.version, party());
      const cancelled = await saveBookingStatus(store, booked.version, 'MS-AABBCCDDEE', 'Cancelled');
      if (!cancelled.ok) throw new Error(cancelled.message);
      const open = await store.load();
      const closed = await store.setAvailability(open.version, {
        changes: [{
          date,
          before: daySnapshot(open.state, date),
          after: { closed: true, packages: [], items: [] },
        }],
      });
      const restored = await saveBookingStatus(store, closed.version, 'MS-AABBCCDDEE', 'Requested');
      expect(restored).toEqual({
        ok: false,
        status: 409,
        message: 'The items for that booking are no longer available.',
      });
      expect((await store.load()).state.bookings[0]?.status).toBe('Cancelled');
    } finally {
      store.close();
    }
  });

  it('rejects a stale availability snapshot and a stale dashboard version', async () => {
    const store = createMemoryStore();
    try {
      const loaded = await store.load();
      const date = futureDate();
      const staleDay = await saveAvailabilityChanges(store, loaded.version, [{
        date,
        before: { closed: true, packages: [], items: [] },
        after: { closed: false, packages: [], items: [] },
      }]);
      expect(staleDay).toEqual({
        ok: false,
        status: 409,
        message: 'Another staff member changed this date. Refresh and review before saving.',
      });
      expect((await store.load()).version).toBe(loaded.version);
      expect((await store.load()).state.daily[date]).toBeUndefined();
      const booked = await store.book(loaded.version, party());
      const staleDesk = await saveBookingStatus(store, loaded.version, 'MS-AABBCCDDEE', 'Cancelled');
      expect(staleDesk).toEqual({ ok: false, status: 409, message: DASHBOARD_CONFLICT });
      expect((await store.load()).state.bookings[0]?.status).toBe('Requested');
      expect((await store.load()).version).toBe(booked.version);
    } finally {
      store.close();
    }
  });

  it('saves a catalog price and a custom price', async () => {
    const store = createMemoryStore();
    try {
      const loaded = await store.load();
      const mini = loaded.state.packages.find((pkg) => pkg.id === 'mini');
      if (!mini) throw new Error('missing Mini Play');
      const priced = await savePackageEdit(store, loaded.version, {
        id: 'mini',
        name: mini.name,
        description: mini.description,
        insurance: mini.insurance,
        hidden: false,
        price: 990,
        fixed: mini.fixed,
        groups: {},
      });
      expect(priced.ok).toBe(true);
      const afterPrice = await store.load();
      expect(afterPrice.state.packages.find((pkg) => pkg.id === 'mini')?.price).toBe(990);
      const custom = afterPrice.state.custom;
      const chairs = await saveCustomEdit(store, afterPrice.version, {
        basics: custom.basics.map((item) => item.price),
        features: custom.features.map((item) => item.price),
        seating: custom.seating.map((item) => item.price),
        service: custom.service,
        inside: custom.inside,
        outside: custom.outside,
        games: custom.games,
        chair: 30,
      });
      expect(chairs.ok).toBe(true);
      expect((await store.load()).state.custom.chair).toBe(30);
    } finally {
      store.close();
    }
  });

  it('rejects a package whose choices fall short and leaves the catalog', async () => {
    const store = createMemoryStore();
    try {
      const loaded = await store.load();
      const lets = loaded.state.packages.find((pkg) => pkg.id === 'lets');
      if (!lets) throw new Error('missing Let’s Play');
      const rejected = await savePackageEdit(store, loaded.version, {
        id: 'lets',
        name: lets.name,
        description: lets.description,
        insurance: lets.insurance,
        hidden: false,
        price: lets.price,
        fixed: lets.fixed,
        groups: { pool: ['Garden Pool'], ride: [], machine: ['Bubble Machine'] },
      });
      expect(rejected).toEqual({
        ok: false,
        status: 400,
        message: 'Add at least 1 options for Inflatable.',
      });
      expect((await store.load()).version).toBe(loaded.version);
      expect((await store.load()).state.packages.find((pkg) => pkg.id === 'lets')?.groups.find((group) => group.id === 'ride')?.options).toEqual(['Turbo Slide', 'Double Water Slide']);
    } finally {
      store.close();
    }
  });

  it('drops a staged hold when the day returns to its snapshot', () => {
    const before = { closed: false, packages: [] as string[], items: [] as string[] };
    const once = toggleHold([], before, '2026-11-22', 'day', 'day');
    expect(once).toEqual([{
      date: '2026-11-22',
      before,
      after: { closed: true, packages: [], items: [] },
    }]);
    expect(toggleHold(once, before, '2026-11-22', 'day', 'day')).toEqual([]);
  });
});
