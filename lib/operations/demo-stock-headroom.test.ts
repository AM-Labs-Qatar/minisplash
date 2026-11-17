import { describe, expect, it } from 'vitest';
import { applyDemoStockHeadroom, seedCatalogStock } from '/Users/abu/Desktop/Coding/minisplash/lib/operations/catalog-stock';
import { freshState, availability, today } from '/Users/abu/Desktop/Coding/minisplash/lib/domain/booking';
import { toPublicWarehouse } from '/Users/abu/Desktop/Coding/minisplash/lib/operations/booking-stock';

describe('demo stock headroom', () => {
  it('makes future dates available after seeding plus demo headroom', () => {
    const state = freshState();
    seedCatalogStock(state);
    expect(applyDemoStockHeadroom(state)).toBe(true);
    state.warehouse = toPublicWarehouse(state.operations, state.bookings);
    const [y, m, d] = today().split('-').map(Number);
    const date = new Date(Date.UTC(y, m - 1, d + 10)).toISOString().slice(0, 10);
    expect(availability(state, date)).toBe('Available');
  });
});
