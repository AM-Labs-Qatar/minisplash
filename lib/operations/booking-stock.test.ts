import { describe, expect, it } from 'vitest';
import { freshState } from '../domain/booking';
import type { ClubState } from '../infrastructure/store/types';
import { seedCatalogStock, syncChairStock } from './catalog-stock';
import { emptyOperations } from './model';
import { eventDayWindow, expandSources, toPublicWarehouse, warehouseCovers } from './booking-stock';

describe('booking warehouse availability', () => {
  it('covers a package when enough free stock exists', () => {
    const ops = emptyOperations();
    ops.catalogSeeded = true;
    ops.stock.push({ sku: 'SLIDE', name: 'Slide', kind: 'equipment', quantity: 2, low: 0 });
    ops.recipes['item:Slide'] = [{ sku: 'SLIDE', quantity: 1 }];
    ops.recipes['package:mini'] = [];
    const warehouse = toPublicWarehouse(ops, []);
    expect(warehouse).toBeDefined();
    expect(warehouseCovers(warehouse!, [{ key: 'item:Slide', quantity: 1 }], '2030-01-15')).toBe(true);
  });

  it('uses the free count of individual chairs to offer quantity options', () => {
    const state: ClubState = freshState();
    seedCatalogStock(state);
    const ops = state.operations!;
    const chairs = ops.stock.find(item => item.name === 'Chair Only')!;
    chairs.quantity = 21;
    chairs.conditionCounts = { damaged: 1, repair: 0, retired: 0 };
    expect(ops.stock.some(item => item.name === '10 kids')).toBe(false);

    const date = '2030-01-15';
    const option = (size: number) => [{ key: 'item:' + size + ' kids', quantity: 1 }];
    const warehouse = toPublicWarehouse(ops, [])!;
    expect(warehouseCovers(warehouse, option(20), date)).toBe(true);
    expect(warehouseCovers(warehouse, option(25), date)).toBe(false);

    const withPending = toPublicWarehouse(ops, [{
      id: 'MS-AAA1110001', date, status: 'Requested', inventorySources: option(10),
    }])!;
    expect(warehouseCovers(withPending, option(10), date)).toBe(true);
    expect(warehouseCovers(withPending, option(15), date)).toBe(false);
  });

  it('converts active reservations for legacy chair sizes without changing the physical count', () => {
    const state: ClubState = freshState();
    seedCatalogStock(state);
    const ops = state.operations!;
    const chairs = ops.stock.find(item => item.name === 'Chair Only')!;
    chairs.quantity = 20;
    const legacy = { sku: 'MS-E041', name: '10 kids', kind: 'equipment' as const, low: 0, quantity: 1 };
    ops.stock.push(legacy);
    ops.recipes['item:10 kids'] = [{ sku: legacy.sku, quantity: 1 }];
    const [from, until] = eventDayWindow('2030-01-15', 0, 0);
    ops.reservations.push({
      bookingId: 'MS-AAA1110001', from, until, turnaround: 0, phase: 'reserved',
      items: [{ sku: legacy.sku, quantity: 1 }, { sku: chairs.sku, quantity: 2 }],
    });

    expect(syncChairStock(state)).toBe(true);
    expect(ops.stock.find(item => item.sku === legacy.sku)?.archived).toBe(true);
    expect(chairs.quantity).toBe(20);
    expect(ops.recipes['item:10 kids']).toEqual([{ sku: chairs.sku, quantity: 10 }]);
    expect(ops.reservations[0]?.items).toEqual([{ sku: chairs.sku, quantity: 12 }]);
    expect(syncChairStock(state)).toBe(false);
  });

  it('rejects when on-hand is zero', () => {
    const ops = emptyOperations();
    ops.catalogSeeded = true;
    ops.stock.push({ sku: 'SLIDE', name: 'Slide', kind: 'equipment', quantity: 0, low: 0 });
    ops.recipes['item:Slide'] = [{ sku: 'SLIDE', quantity: 1 }];
    const warehouse = toPublicWarehouse(ops, [])!;
    expect(warehouseCovers(warehouse, [{ key: 'item:Slide', quantity: 1 }], '2030-01-15')).toBe(false);
  });

  it('counts pending bookings without a reservation as soft holds', () => {
    const ops = emptyOperations();
    ops.catalogSeeded = true;
    ops.stock.push({ sku: 'SLIDE', name: 'Slide', kind: 'equipment', quantity: 1, low: 0 });
    ops.recipes['item:Slide'] = [{ sku: 'SLIDE', quantity: 1 }];
    ops.recipes['package:mini'] = [];
    const warehouse = toPublicWarehouse(ops, [{
      id: 'MS-AAA1110001',
      date: '2030-01-15',
      status: 'Requested',
      packageId: 'mini',
      inventorySources: [{ key: 'item:Slide', quantity: 1 }],
    }])!;
    expect(warehouse.pending).toHaveLength(1);
    expect(warehouseCovers(warehouse, [{ key: 'item:Slide', quantity: 1 }], '2030-01-15')).toBe(false);
    expect(warehouseCovers(warehouse, [{ key: 'item:Slide', quantity: 1 }], '2030-01-16')).toBe(true);
  });

  it('blocks the next day when setup and turnaround make soft holds overlap', () => {
    const ops = emptyOperations();
    ops.catalogSeeded = true;
    ops.setup = 30;
    ops.turnaround = 60;
    ops.stock.push({ sku: 'MS-C002', name: 'Bubble/Foam Liquid', kind: 'consumable', quantity: 1, low: 0 });
    ops.recipes['item:Bubble/Foam Liquid'] = [{ sku: 'MS-C002', quantity: 1 }];
    const warehouse = toPublicWarehouse(ops, [{
      id: 'MS-AAA1110001',
      date: '2030-01-15',
      status: 'Requested',
      inventorySources: [{ key: 'item:Bubble/Foam Liquid', quantity: 1 }],
    }])!;
    expect(warehouseCovers(warehouse, [{ key: 'item:Bubble/Foam Liquid', quantity: 1 }], '2030-01-15')).toBe(false);
    expect(warehouseCovers(warehouse, [{ key: 'item:Bubble/Foam Liquid', quantity: 1 }], '2030-01-16')).toBe(false);
  });

  it('expands recipes and builds a Qatar day window', () => {
    expect(expandSources({ 'item:A': [{ sku: 'A', quantity: 2 }] }, [{ key: 'item:A', quantity: 3 }])).toEqual([
      { sku: 'A', quantity: 6 },
    ]);
    const [from, until] = eventDayWindow('2030-06-01', 30, 60);
    expect(until - from).toBe(24 * 3600_000 + 90 * 60_000);
  });
});
