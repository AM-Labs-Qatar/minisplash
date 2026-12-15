import { expect, it } from 'vitest';
import { warehouseCovers, type PublicWarehouse } from './booking-stock';

// Property tests over warehouseCovers with seeded random warehouses and soft
// holds: it must agree with free = quantity - same-day pending demand, more
// pending demand never frees stock, and a booking never blocks itself.
const RUNS = 300;
const SKUS = ['chair', 'table', 'arch'];
const DATES = ['2027-03-10', '2027-03-11', '2027-03-20'];

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const int = (rand: () => number, max: number) => Math.floor(rand() * (max + 1));

function warehouse(rand: () => number): PublicWarehouse {
  return {
    stock: SKUS.map((sku) => ({ sku, name: sku, kind: 'equipment' as const, quantity: int(rand, 10) })),
    recipes: { kit: SKUS.map((sku) => ({ sku, quantity: 1 + int(rand, 2) })) },
    holds: [],
    exceptions: [],
    setup: 0,
    turnaround: 0,
    pending: Array.from({ length: int(rand, 4) }, (_, index) => ({
      bookingId: `MS-P${index}`,
      date: DATES[int(rand, DATES.length - 1)]!,
      items: SKUS.map((sku) => ({ sku, quantity: int(rand, 3) })),
    })),
  };
}

function model(w: PublicWarehouse, kits: number, date: string, except?: string): boolean {
  return w.recipes.kit!.every((row) => {
    const stock = w.stock.find((item) => item.sku === row.sku)!;
    const held = w.pending
      .filter((soft) => soft.date === date && soft.bookingId !== except)
      .reduce((sum, soft) => sum + (soft.items.find((item) => item.sku === row.sku)?.quantity ?? 0), 0);
    return stock.quantity - held >= row.quantity * kits;
  });
}

it('agrees with the free-stock model, never frees stock for more demand, and ignores the booking itself', () => {
  const now = Date.UTC(2027, 0, 1);
  for (let seed = 1; seed <= RUNS; seed += 1) {
    const rand = rng(seed);
    const w = warehouse(rand);
    const kits = 1 + int(rand, 2);
    const date = DATES[int(rand, DATES.length - 1)]!;
    const covers = warehouseCovers(w, [{ key: 'kit', quantity: kits }], date, now);
    expect(covers, `seed ${seed}`).toBe(model(w, kits, date));

    const more = { ...w, pending: [...w.pending, { bookingId: 'MS-EXTRA', date, items: SKUS.map((sku) => ({ sku, quantity: 1 })) }] };
    if (!covers) expect(warehouseCovers(more, [{ key: 'kit', quantity: kits }], date, now), `seed ${seed}: more demand freed stock`).toBe(false);

    const own = w.pending[0];
    if (own) {
      expect(warehouseCovers(w, [{ key: 'kit', quantity: kits }], date, now, own.bookingId), `seed ${seed}: except`).toBe(model(w, kits, date, own.bookingId));
    }
  }
});
