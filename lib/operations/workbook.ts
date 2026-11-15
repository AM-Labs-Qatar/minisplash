import data from './workbook-stock.json';
import type { ClubState } from '../infrastructure/store/types';
import { seedCatalogStock } from './catalog-stock';
import type { StockKind } from './model';

export function importWorkbook(state: ClubState, actor: string, at: string) {
  seedCatalogStock(state);
  const ops = state.operations!;
  if (ops.workbookUsage) return false;
  const ids = data.stock.map((row, index) => {
    // Face Painting is a service. Its stock remains separate from the booking option.
    if (row.name === 'Face Painting') return undefined;
    const recipe = ops.recipes['item:' + row.name];
    const mappedSku = recipe?.length === 1 && recipe[0]?.quantity === 1 ? recipe[0].sku : undefined;
    let stock = ops.stock.find(item => item.sku === mappedSku || item.name.toLowerCase() === row.name.toLowerCase());
    if (!stock) {
      const base = 'MS-W' + String(index + 1).padStart(3, '0');
      let sku = base;
      for (let suffix = 2; ops.stock.some(item => item.sku === sku); suffix++) sku = base + '-' + suffix;
      stock = { sku, name: row.name, kind: row.kind as StockKind, low: 0, quantity: 0 };
      ops.stock.push(stock);
    }
    const { sku } = stock;
    stock.workbook = { category: row.category, listed: row.listed, condition: row.condition, notes: row.notes };
    if (!stock.quantity && !ops.movements.some(movement => movement.sku === sku) && row.quantity) {
      stock.quantity = row.quantity;
      ops.movements.push({ sku, quantity: row.quantity, reason: 'Workbook opening count', actor, at });
    }
    return sku;
  });

  const sharedLiquid = ops.stock.find(item => item.name === 'Bubble/Foam Liquid')?.sku;
  for (const machine of ['Bubble', 'Foam']) {
    const liquid = ops.stock.find(item => item.name === machine + ' Liquid')?.sku;
    if (!sharedLiquid || !liquid) continue;
    for (const source of [`${machine} Machine`, `${machine} Machine (1 bottle)`]) {
      const recipe = ops.recipes['item:' + source];
      if (recipe?.some(row => row.sku === liquid)) continue;
      for (const row of recipe ?? []) if (row.sku === sharedLiquid) row.sku = liquid;
    }
  }

  // A repeated line for the same asset and event is one usage record.
  const keys = new Set<string>();
  ops.workbookUsage = data.usage.flatMap(row => {
    const sku = ids[row.item];
    const key = row.event + ':' + row.unit;
    if (!sku || keys.has(key)) return [];
    keys.add(key);
    return [{ sku, date: row.date, event: row.event, units: 1 }];
  });
  return true;
}
