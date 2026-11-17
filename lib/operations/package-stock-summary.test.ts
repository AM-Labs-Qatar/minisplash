import { describe, expect, it } from 'vitest';
import { freshState } from '../domain/booking';
import type { ClubState } from '../infrastructure/store/types';
import { expandSources } from './booking-stock';
import { seedCatalogStock } from './catalog-stock';

describe('package stock summary', () => {
  it('always-reserved stock for Mini Play includes the full fixed lineup, not only Ball Pit', () => {
    const state: ClubState = freshState();
    seedCatalogStock(state);
    const ops = state.operations!;
    const mini = state.packages.find((pkg) => pkg.id === 'mini')!;
    const keys = [`package:${mini.id}`, ...mini.fixed.map((name) => `item:${name}`)];
    const demand = expandSources(
      ops.recipes,
      keys.map((key) => ({ key, quantity: 1 })),
    );
    const names = demand.map((row) => ops.stock.find((item) => item.sku === row.sku)?.name);
    expect(names).toEqual(expect.arrayContaining([
      'Slide', 'Shaded Pool', 'Ball Pit', 'Castle Bounce', 'Floor mat', 'Artificial grass', 'Fencing',
    ]));
    expect(names.filter((name) => name === 'Ball Pit')).toHaveLength(1);
    expect(names.length).toBeGreaterThan(10);
  });
});

