import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { quoteState } from '../booking/wizard';
import { bookingQuote, freshState, today } from '../domain/booking';
import { createMemoryStore } from '../infrastructure/store/memory-store';
import { publicState } from '../infrastructure/store/types';
import { landingModel } from '../marketing/landing';
import { createPackage, savePackageEdit } from '../staff/desk';
import { applySummerCatalog } from './summer-catalog';

it('updates legacy package options once and retains staff prices and booking records', () => {
  const state = { ...freshState(), bookings: [{ id: 'MS-0000000001', date: '2026-12-01', packageId: 'lets', status: 'Confirmed', items: ['gorilla-sprinkler'] }] };
  const lets = state.packages.find(pkg => pkg.id === 'lets')!;
  lets.price = 1234;
  lets.fixed = lets.fixed.map(name => name === 'Dinosaur Sprinkler' ? 'Gorilla Sprinkler' : name);
  lets.groups[0]!.options[0] = 'Garden Pool';
  lets.groups[1]!.options[1] = 'Double Water Slide';
  lets.groups[1]!.options.push('Castle Bounce');
  expect(applySummerCatalog(state)).toBe(true);
  expect(lets.fixed).toContain('Dinosaur Sprinkler');
  expect(lets.fixed).not.toContain('Gorilla Sprinkler');
  expect(lets.groups[0]!.options).toEqual(['Music Pool', 'Candy Pool', 'Hoop Pool']);
  expect(lets.groups[1]!.options).toEqual(['Turbo Slide', 'Dodge & Drench']);
  expect(lets.price).toBe(1234);
  expect(state.bookings[0]!.items).toEqual(['gorilla-sprinkler']);
  lets.groups[0]!.options = ['Hoop Pool'];
  expect(applySummerCatalog(state)).toBe(false);
  expect(lets.groups[0]!.options).toEqual(['Hoop Pool']);
});

it('uses the workbook Music Pool SKU for the published package catalog', async () => {
  const store = createMemoryStore(true);
  try {
    const { state } = await store.operate({ id: randomUUID(), type: 'import-workbook' }, 'Staff');
    const pool = state.operations!.stock.find(item => item.name === 'Music Pool')!;
    expect(pool.quantity).toBe(1);
    expect(state.operations!.recipes['item:Music Pool']).toEqual([{ sku: pool.sku, quantity: 1 }]);
  } finally {
    store.close();
  }
});

it('creates a hidden package draft and publishes it with inventory-backed choices', async () => {
  const store = createMemoryStore();
  try {
    const { version } = await store.operate({
      id: randomUUID(), type: 'stock-details', openingCount: 1,
      item: { sku: 'TUNNEL', name: 'Play tunnel', kind: 'equipment', low: 0, imageUrl: 'https://example.test/tunnel.jpg' },
    }, 'Staff');
    const id = 'package-' + randomUUID();
    const draft = { name: 'Tunnel party', description: 'Party with optional tunnel.', hidden: true, insurance: 250,
      price: 800, fixed: [], groups: {}, choiceGroups: [], coverItem: 'Play tunnel' };
    expect(await createPackage(store, version, draft, id)).toMatchObject({ ok: true });
    const saved = await store.load();
    expect(landingModel(publicState(saved.state)).packages.some(pkg => pkg.id === id)).toBe(false);
    expect(await savePackageEdit(store, saved.version, {
      ...draft, hidden: false, id, choiceGroups: [{ id: 'choice-tunnel', item: '', name: 'Activity', min: 1, max: 1, options: ['Play tunnel'] }],
    })).toMatchObject({ ok: true });
    const { state } = await store.load();
    const customer = publicState(state);
    const pkg = customer.packages.find(row => row.id === id)!;
    expect(pkg.no).toBe('05');
    expect(landingModel(customer).packages.find(row => row.id === id)).toMatchObject({ label: 'Package 5', image: draft.coverItem && 'https://example.test/tunnel.jpg' });
    expect(bookingQuote(pkg, quoteState(customer), { 'opt-choice-tunnel': ['Play tunnel'] }, today()).errors).toEqual([]);
    expect(state.operations?.recipes['item:Play tunnel']).toEqual([{ sku: 'TUNNEL', quantity: 1 }]);
  } finally {
    store.close();
  }
});
