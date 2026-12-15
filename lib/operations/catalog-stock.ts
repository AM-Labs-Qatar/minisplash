import { assertDemoAllowed } from '../infrastructure/guard-error';
import { ADDONS, CATALOG, CUSTOM, chairOptionQuantity } from '../domain/catalog';
import type { ClubState } from '../infrastructure/store/types';
import { emptyOperations, type Operations, type Quantity, type StockKind } from './model';

// The numbers are permanent. Append new entries so existing SKUs stay stable.
const equipment = [
  'Slide', 'Shaded Pool', 'Little Seesaw', 'Sand & Water Table', 'Corner House',
  'Waterfall Wall', 'Ball Pit', 'Roller Coaster', 'Bubble Machine', 'Shark Pool with Sprinkler',
  'Castle Bounce', 'Rainbow Sprinkler', 'Giant Connect 4', 'Gorilla Sprinkler', 'Garden Pool',
  'Candy Pool', 'Hoop Pool', 'Turbo Slide', 'Double Water Slide', 'Foam Machine', 'Sunshade Pool',
  'Happy Hop', 'FB Sport', 'Small MiniSplash', 'Infinity Slide', 'Dodge & Drench', 'Big MiniSplash',
  'Monster Knockout', 'Space Sprinkler', 'Bouncy Pool', 'Dinosaur Sprinkler', 'Chair Only',
  'Table Only', 'Sunglasses Rental', 'Palm Slide', 'Water Filter', 'Floor mat', 'Artificial grass',
  'Fencing', 'Small towels',
  // Keep the four retired chair-size SKU slots empty.
  null, null, null, null, 'Music Pool',
];
// The retired combined SKU keeps its history. New sales use separate bottle SKUs.
const supplies = ['Water Guns (5)', 'Bubble/Foam Liquid', 'Bubble Liquid', 'Foam Liquid'];
const services = ['Face Painting', 'Female supervisor'];
const included = ['Floor mat', 'Artificial grass', 'Fencing'];
const components: Record<string, [string, number][]> = {
  'Table & 2 Chairs': [['Table Only', 1], ['Chair Only', 2]],
  'Table & 6 Chairs': [['Table Only', 1], ['Chair Only', 6]],
};
for (const option of CUSTOM.seating) {
  components[option.name] = [['Chair Only', chairOptionQuantity(option.name)]];
}
for (const machine of ['Bubble Machine', 'Foam Machine']) {
  components[machine] = [[machine, 1], [machine.replace('Machine', 'Liquid'), 1]];
  components[machine + ' (1 bottle)'] = components[machine]!;
}

const catalogNames = new Set([
  ...CATALOG.flatMap(pkg => [...pkg.fixed, ...pkg.groups.flatMap(group => group.options)]),
  ...[...CUSTOM.basics, ...CUSTOM.features, ...CUSTOM.seating, ...ADDONS].map(item => item.name),
  ...included, 'Small towels', ...services,
]);

/** Local memory demo only: give seeded SKUs enough on-hand stock for the customer calendar. */
export function applyDemoStockHeadroom(state: ClubState): boolean {
  assertDemoAllowed();
  const stock = state.operations?.stock;
  if (!stock?.length) return false;
  let changed = false;
  for (const item of stock) {
    if (item.kind === 'equipment' && item.quantity < 10) {
      item.quantity = 10;
      changed = true;
    }
    if (item.kind === 'consumable' && item.quantity < 40) {
      item.quantity = 40;
      changed = true;
    }
  }
  return changed;
}

/** Bootstrap or refresh recipe keys. Does not invent SKUs for novel package option names after the first seed. */
export function seedCatalogStock(state: ClubState): boolean {
  const ops = state.operations ??= emptyOperations();
  const additional = [...new Set(state.packages.flatMap(pkg => [
    ...pkg.fixed, ...pkg.groups.flatMap(group => group.options),
  ]))].filter(name => name && !catalogNames.has(name) && !ops.recipes['item:' + name]);

  if (ops.catalogSeeded) {
    let changed = syncChairStock(state);
    changed = splitLiquidStock(ops) || changed;
    const music = registerMusicPool(ops);
    changed = music || changed;
    for (const name of additional) {
      const key = 'item:' + name;
      if (ops.recipes[key]) continue;
      ops.recipes[key] = [];
      changed = true;
    }
    return changed;
  }

  const ids = new Map<string, string>();
  function register(names: (string | null)[], kind: StockKind, prefix: string) {
    names.forEach((name, index) => {
      if (!name) return;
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
  for (const name of additional) {
    ops.recipes['item:' + name] = [];
  }
  splitLiquidStock(ops);
  ops.catalogSeeded = true;
  syncChairStock(state);
  return true;
}

export function syncChairStock(state: ClubState): boolean {
  const ops = state.operations;
  if (!ops?.catalogSeeded) return false;
  const chairSku = ops.stock.find(item => item.name.trim().toLowerCase() === 'chair only' && item.kind === 'equipment')?.sku
    ?? ops.recipes['item:Chair Only']?.find(row => ops.stock.some(item => item.sku === row.sku && item.kind === 'equipment'))?.sku;
  if (!chairSku) return false;

  let changed = false;
  const legacySkus = new Map<string, number>();
  for (const item of ops.stock) {
    const quantity = chairOptionQuantity(item.name);
    if (item.kind !== 'equipment' || !quantity || item.sku === chairSku) continue;
    legacySkus.set(item.sku, quantity);
    if (!item.archived) {
      item.archived = true;
      changed = true;
    }
  }
  for (const name of ['Chair Only', ...CUSTOM.seating.map(option => option.name)]) {
    const key = 'item:' + name;
    const quantity = chairOptionQuantity(name) || 1;
    const recipe = ops.recipes[key];
    if (recipe?.length === 1 && recipe[0]?.sku === chairSku && recipe[0].quantity === quantity) continue;
    ops.recipes[key] = [{ sku: chairSku, quantity }];
    changed = true;
  }

  const convert = (items: Quantity[]): Quantity[] => {
    if (!items.some(row => legacySkus.has(row.sku))) return items;
    const updated = items.filter(row => row.sku !== chairSku && !legacySkus.has(row.sku));
    const quantity = items.reduce((total, row) => {
      const multiplier = row.sku === chairSku ? 1 : legacySkus.get(row.sku) ?? 0;
      return total + multiplier * row.quantity;
    }, 0);
    if (quantity) updated.push({ sku: chairSku, quantity });
    changed = true;
    return updated;
  };

  for (const hold of ops.reservations) {
    if (hold.phase !== 'returned' && hold.phase !== 'released') hold.items = convert(hold.items);
  }
  for (const booking of state.bookings) {
    if (booking.inventoryOverride && booking.status !== 'Completed' && booking.status !== 'Cancelled') {
      booking.inventoryOverride = convert(booking.inventoryOverride);
    }
  }
  return changed;
}

function splitLiquidStock(ops: Operations): boolean {
  const legacy = ops.stock.find(item => item.name === 'Bubble/Foam Liquid');
  let changed = false;
  for (const machine of ['Bubble', 'Foam']) {
    const name = machine + ' Liquid';
    let liquid = ops.stock.find(item => item.name === name);
    if (!liquid) {
      const base = machine === 'Bubble' ? 'MS-C003' : 'MS-C004';
      let sku = base;
      for (let suffix = 2; ops.stock.some(item => item.sku === sku); suffix++) sku = base + '-' + suffix;
      liquid = { sku, name, kind: 'consumable', low: 0, quantity: 0 };
      ops.stock.push(liquid);
      changed = true;
    }
    if (!Object.hasOwn(ops.recipes, 'item:' + name)) {
      ops.recipes['item:' + name] = [{ sku: liquid.sku, quantity: 1 }];
      changed = true;
    }
    for (const source of [machine + ' Machine', machine + ' Machine (1 bottle)']) {
      for (const row of ops.recipes['item:' + source] ?? []) {
        if (!legacy || row.sku !== legacy.sku) continue;
        row.sku = liquid.sku;
        changed = true;
      }
    }
  }
  return changed;
}

function registerMusicPool(ops: Operations): boolean {
  const source = 'item:Music Pool';
  if (Object.hasOwn(ops.recipes, source)) return false;
  let stock = ops.stock.find(item => item.name === 'Music Pool');
  if (!stock) {
    const base = 'MS-E045';
    let sku = base;
    for (let suffix = 2; ops.stock.some(item => item.sku === sku); suffix++) sku = base + '-' + suffix;
    stock = { sku, name: 'Music Pool', kind: 'equipment', quantity: 0, low: 0 };
    ops.stock.push(stock);
  }
  ops.recipes[source] = [{ sku: stock.sku, quantity: 1 }];
  return true;
}
