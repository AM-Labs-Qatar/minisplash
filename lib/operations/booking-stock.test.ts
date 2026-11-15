import { describe, expect, it } from 'vitest';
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
