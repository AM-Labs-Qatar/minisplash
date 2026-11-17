import { chairOptionQuantity } from '../domain/catalog';
import { requireCondition } from './guard';
import type { Operations, Quantity } from './model';
import { getStock, isQuantity } from './stock';

export type CatalogCommand = { type: 'recipe'; source: string; items: Quantity[] };

export function applyCatalogCommand(ops: Operations, command: CatalogCommand): string {
  requireCondition(/^(item|package):.{1,120}$/.test(command.source), 'Choose a package or item to map.');
  requireCondition(
    command.source !== 'item:Chair Only' && (!command.source.startsWith('item:') || !chairOptionQuantity(command.source.slice(5))),
    'Chair quantities use the Chair Only stock count.',
  );
  requireCondition(
    command.items.length <= 150
      && new Set(command.items.map(row => row.sku)).size === command.items.length
      && command.items.every(row => isQuantity(row.quantity) && row.quantity > 0),
    'Enter one positive quantity per SKU.',
  );
  command.items.forEach(row => getStock(ops, row.sku));
  ops.recipes[command.source] = command.items;
  return `Updated stock mapping for ${command.source}`;
}
