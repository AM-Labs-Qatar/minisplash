import { describe, expect, it } from 'vitest';
import { availability, bookingQuote, today } from '../domain/booking';
import { quoteState } from '../booking/wizard';
import { packageCover, packageCoverFor } from '../marketing/landing';
import { inventoryImagePath } from '../operations/evidence';

import { createMemoryStore } from '../infrastructure/store/memory-store';
import { publicState, type BookingRequest } from '../infrastructure/store/types';
import {
  DASHBOARD_CONFLICT,
  ensureDemoRequest,
  saveAvailabilityChanges,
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
      name: ['Test Customer'],
      location: ['87'],
      house: ['8'], zone: ['54'], termsAccepted:['yes'], policyVersion:['minisplash-customer-policy-v2'],
      tel: [String(50_000_000)],
      email: ['customer@example.test'],
      area: ['West Bay'],
      pin: ['25.29,51.53'],
    },
  };
}

describe('staff desk writes', () => {
  it('seeds a local desk sample and leaves a second call unchanged', async () => {
    const store = createMemoryStore(true);
    try {
      await ensureDemoRequest(store);
      await ensureDemoRequest(store);
      const loaded = await store.load();
      const ids = loaded.state.bookings.map((booking) => booking.id).sort();
      expect(ids).toEqual([
        'MS-AAA1110001',
        'MS-BBB2220002',
        'MS-CCC3330003',
        'MS-DDD4440004',
        STAFF_DEMO_BOOKING_ID,
        'MS-EEE5550005',
        'MS-FFF6660006',
      ].sort());
      expect(loaded.state.bookings.find((booking) => booking.id === STAFF_DEMO_BOOKING_ID)?.status).toBe('Requested');
      expect(loaded.state.bookings.find((booking) => booking.id === 'MS-BBB2220002')?.status).toBe('Confirmed');
      expect(loaded.state.bookings.find((booking) => booking.id === 'MS-FFF6660006')?.status).toBe('Cancelled');
      expect(loaded.state.operations?.invoices.length).toBeGreaterThan(0);
      expect(publicState(loaded.state).bookings[0]?.items?.length).toBeGreaterThan(0);
    } finally {
      store.close();
    }
  });

  it('cancels a booking through fulfillment and frees its stock', async () => {
    const store = createMemoryStore(true);
    try {
      const loaded = await store.load();
      const stocked = structuredClone(loaded.state);
      for (const item of stocked.operations?.stock ?? []) item.quantity = Math.max(item.quantity, 2);
      await store.save(loaded.version, stocked);
      const date = futureDate();
      const booked = await store.book((await store.load()).version, party());
      expect(publicState(booked.state).bookings).toEqual([expect.objectContaining({ date })]);
      const cancelled = await store.operate(
        { id: '11111111-1111-4111-8111-111111111111', type: 'cancel', bookingId: 'MS-AABBCCDDEE' },
        'staff',
      );
      expect(cancelled.state.bookings[0]?.status).toBe('Cancelled');
      expect(publicState(cancelled.state).bookings).toEqual([]);
      expect(availability(cancelled.state, date)).toBe('Available');
      const again = await store.book(cancelled.version, { ...party(), id: 'MS-1122334455' });
      expect(again.receipt.id).toBe('MS-1122334455');
      expect(publicState(again.state).bookings).toHaveLength(1);
    } finally {
      store.close();
    }
  });

  it('rejects a stale availability snapshot and a stale package save', async () => {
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
      const mini = booked.state.packages.find((pkg) => pkg.id === 'mini');
      if (!mini) throw new Error('missing Mini Play');
      const staleDesk = await savePackageEdit(store, loaded.version, {
        id: 'mini',
        name: mini.name,
        description: mini.description,
        insurance: mini.insurance,
        hidden: Boolean(mini.hidden),
        price: mini.price ?? 0,
        offerPrice: mini.offerPrice,
        fixed: [...mini.fixed],
        groups: Object.fromEntries(mini.groups.map((group) => [group.id, [...group.options]])),
      });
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
      expect((await store.load()).state.packages.find((pkg) => pkg.id === 'lets')?.groups.find((group) => group.id === 'ride')?.options).toEqual(['Turbo Slide', 'Dodge & Drench']);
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

it('publishes inventory images and enforces staff-defined package choices in the customer quote', async () => {
  const store = createMemoryStore();
  const imageUrl = 'https://example.com/splash.jpg';
  const snapshot = await store.operate({
    id: '12345678-1234-4234-8234-123456789abc', type: 'stock-details', openingCount: 2,
    item: { sku: 'SPLASH', name: 'Splash tunnel', kind: 'equipment', low: 0, imageUrl },
  }, 'Staff');
  const pkg = snapshot.state.packages.find(item => item.id === 'mini')!;
  const edit = {
    ...pkg, hidden: false, fixed: [], groups: {},
    choiceGroups: [{ id: 'choice-tunnel', name: 'Tunnels', item: '', min: 0, max: 1, options: ['Splash tunnel'] }],
  };
  expect(await savePackageEdit(store, snapshot.version, edit)).toMatchObject({ ok: true });
  const published = await store.load();
  const customer = quoteState(publicState(published.state));
  const menu = customer.packages.find(item => item.id === 'mini')!;
  expect(customer.itemImages?.['Splash tunnel']).toBe(imageUrl);
  expect(bookingQuote(menu, customer, {}, futureDate()).errors).toEqual([]);
  expect(bookingQuote(menu, customer, { 'opt-choice-tunnel': ['Splash tunnel'] }, futureDate()).items).toContain('splash-tunnel');
  expect(published.state.operations?.recipes['item:Splash tunnel']).toEqual([{ sku: 'SPLASH', quantity: 1 }]);
  expect(await savePackageEdit(store, published.version, {
    ...edit, choiceGroups: [{ ...edit.choiceGroups[0], min: 1 }],
  })).toMatchObject({ ok: true });
  const required = quoteState(publicState((await store.load()).state));
  expect(bookingQuote(required.packages.find(item => item.id === 'mini')!, required, {}, futureDate()).errors)
    .toContain('Choose exactly 1 for Tunnels.');
});

it('uploads, replaces and resets a package cover in the package save transaction', async () => {
  const store = createMemoryStore();
  try {
    const before = await store.load();
    const pkg = before.state.packages.find(item => item.id === 'mini')!;
    const groups = Object.fromEntries(pkg.groups.map(group => [group.id, group.options]));
    const edit = { ...pkg, hidden: Boolean(pkg.hidden), groups };
    const jpeg = '/9j/2Q==';
    expect(packageCoverFor(pkg)).toBe(packageCover(pkg.art));

    expect(await savePackageEdit(store, before.version, { ...edit, coverPhoto: jpeg })).toMatchObject({ ok: true });
    const first = await store.load();
    const firstCover = publicState(first.state).packages.find(item => item.id === pkg.id)!;
    expect(firstCover.coverImageId).toBeDefined();
    expect(packageCoverFor(firstCover)).toBe(inventoryImagePath(firstCover.coverImageId!));
    await expect(store.getInventoryPhoto(firstCover.coverImageId!)).resolves.toBe(jpeg);

    expect(await savePackageEdit(store, first.version, { ...edit, coverPhoto: 'invalid' })).toMatchObject({ ok: false });
    expect(await store.load()).toEqual(first);
    expect(await savePackageEdit(store, first.version, { ...edit, coverPhoto: jpeg })).toMatchObject({ ok: true });
    const second = await store.load();
    const secondCover = second.state.packages.find(item => item.id === pkg.id)!.coverImageId!;
    expect(secondCover).not.toBe(firstCover.coverImageId);
    await expect(store.getInventoryPhoto(firstCover.coverImageId!)).resolves.toBeNull();
    await expect(store.getInventoryPhoto(secondCover)).resolves.toBe(jpeg);

    expect(await savePackageEdit(store, second.version, { ...edit, coverPhoto: null })).toMatchObject({ ok: true });
    const reset = (await store.load()).state.packages.find(item => item.id === pkg.id)!;
    expect(packageCoverFor(reset)).toBe(packageCover(pkg.art));
    await expect(store.getInventoryPhoto(secondCover)).resolves.toBeNull();
  } finally {
    store.close();
  }
});
