import { deliveryChoices } from './booking';
import { describe, expect, it } from 'vitest';
import { ADDONS, CUSTOM } from './catalog';
import {
  availability,
  bookingProgressTotal,
  bookingQuote,
  bookingStartingTotal,
  hourlyQuote,
  dataView,
  freshState,
  sellableItems,
  parseIsoDate,
  today,
  validDetails,
} from './booking';

function futureDate(): string {
  const [year, month, day] = today().split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day + 40)).toISOString().slice(0, 10);
}

function fields(overrides: Record<string, string> = {}) {
  const values = {
    name: 'Sara', email:'test@example.com',
    location: '87', house:'8', zone:'54',
    tel: '+974 5555 1234',
    area: 'West Bay',
    pin: '25.285447,51.531040',
    ...overrides,
  };
  return dataView(Object.fromEntries(Object.entries(values).map(([key, value]) => [key, [value]])));
}

describe('booking domain', () => {
  it('quotes Mini Play base price plus insurance', () => {
    const state = freshState();
    const mini = state.packages.find((pkg) => pkg.id === 'mini');
    if (!mini) throw new Error('missing Mini Play');
    const quoted = bookingQuote(mini, state, {}, futureDate());
    expect(quoted.errors).toEqual([]);
    expect(quoted.delivery).toBeNull();
    expect(quoted.lines).toEqual([
      { name: 'Mini Play', amount: 900 },
      { name: 'Refundable insurance', amount: 250 },
    ]);
    expect(quoted.total).toBe(1150);
    expect(bookingProgressTotal(quoted.lines)).toBe(900);
    expect(bookingStartingTotal(mini, state.custom)).toBe(900);
  });

  it('returns Closed for a closed day', () => {
    const state = freshState();
    const date = futureDate();
    state.blocks.push({ date });
    expect(availability(state, date)).toBe('Closed');
  });

  it('item-key collision keeps a single bubble-machine id', () => {
    const state = freshState();
    const names = [...state.packages.flatMap((pkg) => pkg.fixed), ...ADDONS.map((item) => item.name)];
    expect(names).toContain('Bubble Machine (1 bottle)');
    expect(names).toContain('Bubble Machine');
    const ids = sellableItems(state).map((item) => item.id);
    expect(ids.filter((id) => id === 'bubble-machine')).toEqual(['bubble-machine']);
    expect(ids).not.toContain('bubble-machine-1-bottle');
  });

  it('legacy whole-day hold blocks every package', () => {
    const state = freshState();
    const date = futureDate();
    state.bookings.push({ id: 'MS-AABBCCDDEE', date, status: 'Requested', packageId: 'mini' });
    expect(availability(state, date)).toBe('Unavailable');
  });

  it('warehouse stock of zero blocks the package that needs that item', () => {
    const state = freshState();
    const date = futureDate();
    const mini = state.packages.find((pkg) => pkg.id === 'mini');
    if (!mini) throw new Error('missing Mini Play');
    for (const pkg of state.packages) pkg.hidden = pkg.id !== 'mini';
    state.warehouse = {
      stock: [{ sku: 'SLIDE', name: 'Slide', kind: 'equipment', quantity: 0 }],
      recipes: {
        'package:mini': [],
        ...Object.fromEntries(mini.fixed.map((name) => [`item:${name}`, name === 'Slide' ? [{ sku: 'SLIDE', quantity: 1 }] : []])),
      },
      holds: [],
      exceptions: [],
      setup: 0,
      turnaround: 0,
      pending: [],
    };
    expect(availability(state, date)).toBe('Unavailable');
    expect(bookingQuote(mini, state, {}, date).errors).toContain('This package is unavailable for your date.');
  });

  it('validDetails rejection for a blank name', () => {
    expect(validDetails(fields({ name: '   ' }))).toBe('Enter your full name.');
    expect(validDetails(fields())).toBe('');
  });

  it('Infinity Slide price 350', () => {
    expect(CUSTOM.features.find((item) => item.name === 'Infinity Slide')?.price).toBe(350);
    expect(ADDONS.find((item) => item.name === 'Infinity Slide')?.price).toBe(350);
  });

  it('seating names collapse to seating-set', () => {
    const state = freshState();
    const date = futureDate();
    expect(sellableItems(state).filter((item) => item.id === 'seating-set')).toEqual([
      { id: 'seating-set', name: 'Tables & Chairs Sets' },
    ]);
    const max = state.packages.find((pkg) => pkg.id === 'max');
    if (!max) throw new Error('missing Fun to the Max');
    expect(max.fixed).toContain('Table & 6 Chairs');
    expect(bookingQuote(max, state, {}, date).items).toContain('seating-set');
    const custom = state.packages.find((pkg) => pkg.id === 'custom');
    if (!custom) throw new Error('missing Make Your Own');
    const quoted = bookingQuote(custom, state, {
      'opt-basics': ['Happy Hop', 'Turbo Slide'],
      'opt-features': ['Small MiniSplash'],
      'opt-seating': ['10 kids'],
    }, date);
    expect(quoted.items).toContain('seating-set');
    expect(quoted.items.filter((id) => id === 'seating-set')).toHaveLength(1);
  });

  it('quotes Face Painting from the catalog hourly rate', () => {
    const face = ADDONS.find((item) => item.name === 'Face Painting');
    if (!face) throw new Error('missing Face Painting');
    expect(hourlyQuote(face, 1)).toEqual({ hours: 2, amount: 300, hoursLabel: '2 hours' });
    expect(hourlyQuote(face, 3)).toEqual({ hours: 4, amount: 400, hoursLabel: '4 hours' });
    expect(hourlyQuote(face, 8)).toEqual({ hours: 9, amount: 650, hoursLabel: '9 hours' });
    expect(hourlyQuote(face, 0)).toBeNull();
    expect(face.unit).toBeUndefined();
    const state = freshState();
    const mini = state.packages.find((pkg) => pkg.id === 'mini');
    if (!mini) throw new Error('missing Mini Play');
    const quoted = bookingQuote(mini, state, { 'addon-face-painting': ['3'] }, futureDate());
    expect(quoted.errors).toEqual([]);
    expect(quoted.lines).toContainEqual({ name: 'Face Painting, 4 hours', amount: 400 });
  });

  it('Chair Only maps to chair-only', () => {
    const state = freshState();
    const mini = state.packages.find((pkg) => pkg.id === 'mini');
    if (!mini) throw new Error('missing Mini Play');
    const quoted = bookingQuote(mini, state, { 'addon-chair-only': ['1'] }, futureDate());
    expect(quoted.errors).toEqual([]);
    expect(quoted.items).toContain('chair-only');
    expect(quoted.lines).toContainEqual({ name: 'Chair Only', amount: 25 });
  });

  it('Asia/Qatar today() format YYYY-MM-DD', () => {
    expect(today(new Date('2026-11-07T20:30:00Z'))).toBe('2026-11-07');
    expect(today(new Date('2026-11-07T21:30:00Z'))).toBe('2026-11-08');
    expect(today()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('parses IsoDate at the boundary', () => {
    expect(parseIsoDate('2026-11-08')).toBe('2026-11-08');
    expect(parseIsoDate('2026-02-31')).toBeNull();
    expect(parseIsoDate('2026-11-08T00:00:00Z')).toBeNull();
  });
});


it('uses the supplied A/B and C/D delivery classifications', () => {
  const [inside, outside] = deliveryChoices(freshState().custom);
  expect(inside).toMatchObject({ zone: 'inside', fee: 100 });
  expect(inside?.areas).toEqual(expect.arrayContaining(['Abu Hamour', 'Al Wakrah', 'Lusail Marina', 'Old Al Rayyan']));
  expect(outside).toMatchObject({ zone: 'outside', fee: 150 });
  expect(outside?.areas).toEqual(expect.arrayContaining(['Mesaieed Industrial Area', 'Al Khor', 'Sealine Resort Area', 'Al Ruwais']));
  expect(inside?.areas.some(area => outside?.areas.includes(area))).toBe(false);
});
