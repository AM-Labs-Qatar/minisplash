import type { Operations, Quantity } from './model';
import { availableStock } from './stock';

export function packageStockOptions(ops: Operations, now = Date.now()): Map<string, Quantity[]> {
  const free = new Map(ops.stock.filter(item => !item.archived).map(item => [item.sku, availableStock(ops, item, now, now + 1, now)]));
  const options = new Map<string, Quantity[]>();
  const names = new Map<string, string[]>();
  for (const item of ops.stock) {
    if (item.archived) continue;
    names.set(item.name, [...(names.get(item.name) ?? []), item.sku]);
  }
  for (const [name, skus] of names) {
    const mapped = ops.recipes[`item:${name}`];
    const recipe = mapped?.length ? mapped : skus.length === 1 ? [{ sku: skus[0]!, quantity: 1 }] : [];
    if (recipe.length && recipe.every(part => (free.get(part.sku) ?? 0) >= part.quantity)) {
      options.set(name, recipe);
    }
  }
  return options;
}
