import type { StockItem } from './model';

export function inventoryCategories(item: StockItem): string[] {
  const source = item.workbook?.category.toLowerCase() ?? '';
  const categories: string[] = [];
  for (const [pattern, label] of [
    [/pck\s*1/, 'Package 1'], [/pck\s*2/, 'Package 2'], [/pck\s*3/, 'Package 3'],
    [/make/, 'Make Your Own'], [/add\s*ons/, 'Add-ons'], [/sale/, 'For sale'], [/rent/, 'Rentals'],
    [/operating/, 'Operating equipment'], [/entertainment|etertaiment/, 'Entertainment'],
    [/painting/, 'Painting'], [/beads/, 'Beads & Glam'], [/clay/, 'Clay molding'],
    [/supervisor/, 'Supervisor equipment'], [/winter/, 'Winter'],
  ] as const) {
    if (pattern.test(source)) categories.push(label);
  }
  return categories.length ? categories : [item.workbook?.category.trim() || 'Uncategorized'];
}
