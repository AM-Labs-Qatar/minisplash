import { ADDONS, CATALOG, CUSTOM } from '../domain/catalog';
import type { ClubState } from '../infrastructure/store/types';
import { emptyOperations, type Quantity, type StockKind } from './model';

// The numbers are permanent. Append new entries so existing SKUs stay stable.
const equipment = [
  'Slide', 'Shaded Pool', 'Little Seesaw', 'Sand & Water Table', 'Corner House',
  'Waterfall Wall', 'Ball Pit', 'Roller Coaster', 'Bubble Machine', 'Shark Pool with Sprinkler',
  'Castle Bounce', 'Rainbow Sprinkler', 'Giant Connect 4', 'Gorilla Sprinkler', 'Garden Pool',
  'Candy Pool', 'Hoop Pool', 'Turbo Slide', 'Double Water Slide', 'Foam Machine', 'Sunshade Pool',
  'Happy Hop', 'FB Sport', 'Small MiniSplash', 'Infinity Slide', 'Dodge & Drench', 'Big MiniSplash',
  'Monster Knockout', 'Space Sprinkler', 'Bouncy Pool', 'Dinosaur Sprinkler', 'Chair Only',
  'Table Only', 'Sunglasses Rental', 'Palm Slide', 'Water Filter', 'Floor mat', 'Artificial grass',
  'Fencing', 'Small towels', '10 kids', '15 kids', '20 kids', '25 kids',
];
const supplies = ['Water Guns (5)', 'Bubble/Foam Liquid'];
const services = ['Face Painting', 'Female supervisor'];
const included = ['Floor mat', 'Artificial grass', 'Fencing', 'Small towels'];
const components: Record<string, [string, number][]> = {
  'Table & 2 Chairs': [['Table Only', 1], ['Chair Only', 2]],
  'Table & 6 Chairs': [['Table Only', 1], ['Chair Only', 6]],
};
for (const machine of ['Bubble Machine', 'Foam Machine']) {
  components[machine] = [[machine, 1], ['Bubble/Foam Liquid', 1]];
  components[machine + ' (1 bottle)'] = components[machine]!;
}

const catalogNames = new Set([
  ...CATALOG.flatMap(pkg => [...pkg.fixed, ...pkg.groups.flatMap(group => group.options)]),
  ...[...CUSTOM.basics, ...CUSTOM.features, ...CUSTOM.seating, ...ADDONS].map(item => item.name),
  ...included, ...services,
]);

export function seedCatalogStock(state: ClubState): boolean {
  const ops = state.operations ??= emptyOperations();
  const additional = [...new Set(state.packages.flatMap(pkg => [
    ...pkg.fixed, ...pkg.groups.flatMap(group => group.options),
  ]))].filter(name => name && !catalogNames.has(name) && !ops.recipes['item:' + name]);

  if (ops.catalogSeeded) {
    if (!additional.length) return false;
    registerAdditional();
    return true;
  }

  function registerAdditional() {
    let number = 101;
    for (const name of additional) {
      const existing = ops.stock.find(item => item.name.trim().toLowerCase() === name.trim().toLowerCase());
      let sku = existing?.sku;
      if (!sku) {
        do { sku = 'MS-E' + String(number++).padStart(3, '0'); }
        while (ops.stock.some(item => item.sku === sku));
        ops.stock.push({ sku, name, kind: 'equipment', quantity: 0, low: 0 });
      }
      ops.recipes['item:' + name] = [{ sku, quantity: 1 }];
    }
  }

  const ids = new Map<string, string>();
  function register(names: string[], kind: StockKind, prefix: string) {
    names.forEach((name, index) => {
      const matching = ops.stock.find(item => item.kind === kind && item.name.trim().toLowerCase() === name.toLowerCase());
      if (matching) {
        ids.set(name, matching.sku);
        return;
      }
      const base = prefix + String(index + 1).padStart(3, '0');
      let sku = base;
      for (let suffix = 2; ops.stock.some(item => item.sku === sku); suffix++) sku = base + '-' + suffix;
      ops.stock.push({ sku, name, kind, quantity: 0, low: 0 });
      ids.set(name, sku);
    });
  }
  register(equipment, 'equipment', 'MS-E');
  register(supplies, 'consumable', 'MS-C');

  function recipe(parts: [string, number][]): Quantity[] {
    return parts.map(([name, quantity]) => {
      const sku = ids.get(name);
      if (!sku) throw new Error('Missing catalog stock item: ' + name);
      return { sku, quantity };
    });
  }

  for (const name of catalogNames) {
    const key = 'item:' + name;
    if (ops.recipes[key]) continue;
    ops.recipes[key] = services.includes(name) ? [] : recipe(components[name] ?? [[name, 1]]);
  }
  for (const pkg of CATALOG) {
    const key = 'package:' + pkg.id;
    ops.recipes[key] ??= pkg.id === 'custom' ? [] : recipe(included.map(name => [name, 1]));
  }
  registerAdditional();
  ops.catalogSeeded = true;
  return true;
}
