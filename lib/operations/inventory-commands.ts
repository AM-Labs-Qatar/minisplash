import { inventoryImagePath } from './evidence';
import type { ClubState } from '../infrastructure/store/types';
import { requireCondition } from './guard';
import type { Operations, StockItem, StockCondition } from './model';
import { availableStock, getStock, isQuantity } from './stock';

export type InventoryCommand =
  | { type: 'condition'; sku: string; counts: StockCondition; remark?: string }
  | { type: 'stock'; item: Omit<StockItem, 'quantity'> }
  | { type: 'stock-details'; item: Omit<StockItem, 'quantity'>; originalSku?: string; quantity?: number; openingCount?: number; photoHash?: string; inventoryPhotoCount?: number; removeInventoryPhotos?: string[] }
  | { type: 'count'; sku: string; quantity: number; expected: number }
  | { type: 'movement'; sku: string; quantity: number; reason: string; bookingId?: string }
  | { type: 'resolve'; exceptionId: string; reason: string; retire: boolean };

export function applyInventoryCommand(
  next: ClubState,
  ops: Operations,
  command: InventoryCommand & { id: string },
  actor: string,
  at: string,
  now: number,
  bookingId?: string,
): string {
  switch (command.type) {
    case 'condition': {
      const stock = getStock(ops, command.sku);
      const counts = Object.values(command.counts);
      requireCondition(counts.every(isQuantity) && counts.reduce((sum, count) => sum + count, 0) <= stock.quantity, 'Condition counts cannot exceed total stock.');
      const remark = command.remark?.trim();
      requireCondition(remark === undefined || remark.length <= 1500, 'Keep the condition remark within 1,500 characters.');
      const before = availableStock(ops, stock, now, Infinity, now);
      stock.conditionCounts = command.counts;
      requireCondition(availableStock(ops, stock, now, Infinity, now) >= Math.min(0, before),
        'These counts would take stock away from an existing reservation or open issue.', 409);
      if (remark !== undefined) stock.conditionRemark = remark;
      return `Updated ${stock.sku}: ${command.counts.damaged} damaged, ${command.counts.repair} in repair, ${command.counts.retired} retired`;
    }
    case 'stock-details':
    case 'stock': {
      const item = command.item;
      requireCondition(item.purchasePrice === undefined || (Number.isFinite(item.purchasePrice) && item.purchasePrice >= 0 && item.purchasePrice <= 100000000), 'Enter a valid purchase price.');
      requireCondition([item.purchasePlace, item.storageLocation].every(value => !value || value.length <= 200), 'Use at most 200 characters.');
      requireCondition(!item.purchaseDate || (/^\d{4}-\d{2}-\d{2}$/.test(item.purchaseDate) && !Number.isNaN(Date.parse(item.purchaseDate))), 'Enter a valid purchase date.');
      requireCondition(!item.packageIds || item.packageIds.every(id => next.packages.some(pkg => pkg.id === id)), 'Choose an existing package.');
      requireCondition(/^[A-Z0-9][A-Z0-9_-]{0,31}$/.test(item.sku) && item.name.trim().length > 0 && item.name.length <= 100 && ['equipment', 'consumable'].includes(item.kind) && isQuantity(item.low), 'Enter a valid SKU, stock name, type and threshold.');
      if (command.type === 'stock-details' && item.imageUrl === inventoryImagePath(command.id) && command.photoHash) {
        item.customerImageEdited = true;
      } else if (item.imageUrl) {
        const url = URL.canParse(item.imageUrl) ? new URL(item.imageUrl) : null;
        requireCondition(url?.protocol === 'https:' && !url.username && !url.password && item.imageUrl.length <= 2048, 'Enter a public HTTPS image URL.');
      }
      const existing = ops.stock.find(row => row.sku === item.sku);
      if (command.type === 'stock-details') {
        if (!command.originalSku) {
          requireCondition(!ops.stock.some(row => row.sku.toUpperCase() === item.sku), 'That SKU is already in use.', 409);
          const quantity = command.openingCount ?? 0;
          requireCondition(isQuantity(quantity), 'Enter a valid starting quantity.');
          ops.stock.push({ ...item, quantity, inventoryPhotos: inventoryPhotoIds(command, []) });
          if (quantity) ops.movements.push({ sku: item.sku, quantity, reason: 'Starting stock', actor, at });
          return `Added stock item ${item.sku}`;
        }
        const stock = getStock(ops, command.originalSku);
        requireCondition(!ops.stock.some(row => row !== stock && row.sku.toUpperCase() === item.sku), 'That SKU is already in use.', 409);
        const oldSku = stock.sku;
        const linkedRows = [
          ...Object.values(ops.recipes).flat(),
          ...next.bookings.flatMap(order => order.inventoryOverride ?? []),
        ];
        const fulfillmentRows = [
          ...ops.reservations.flatMap(reservation => [...reservation.items, ...reservation.inspection ?? []]),
          ...ops.exceptions,
        ];
        requireCondition(stock.kind === item.kind || !fulfillmentRows.some(row => row.sku === oldSku), 'Stock type cannot change after this item has been reserved or inspected.', 409);
        const targetQuantity = command.quantity;
        if (targetQuantity !== undefined && targetQuantity !== stock.quantity) {
          requireCondition(isQuantity(targetQuantity), 'Enter a valid total stock count.');
          const change = targetQuantity - stock.quantity;
          requireCondition(change > 0 || availableStock(ops, stock, now, Infinity, now) + change >= 0,
            'Total stock cannot be lower than the units marked damaged, in repair, retired, held for return reports, or reserved. Review Item condition and reservations.', 409);
          ops.movements.push({ sku: oldSku, quantity: change, reason: 'Stock count updated', actor, at });
          stock.quantity = targetQuantity;
        }
        if (oldSku !== item.sku) {
          for (const row of [...linkedRows, ...fulfillmentRows, ...ops.movements, ...ops.workbookUsage ?? []]) {
            if (row.sku === oldSku) row.sku = item.sku;
          }
        }
        stock.inventoryPhotos = inventoryPhotoIds(command, stock.inventoryPhotos ?? []);
        Object.assign(stock, item);
        return oldSku === item.sku ? `Edited stock item ${item.sku}` : `Changed SKU from ${oldSku} to ${item.sku}`;
      }
      requireCondition(!existing || existing.kind === item.kind, 'An existing SKU cannot change stock type.');
      if (existing) Object.assign(existing, item);
      else ops.stock.push({ ...item, quantity: 0 });
      return `Saved stock item ${item.sku}`;
    }
    case 'count':
    case 'movement': {
      const stock = getStock(ops, command.sku);
      let quantity = command.quantity;
      let reason = 'Stock count updated';
      if (command.type === 'count') {
        requireCondition(isQuantity(quantity), 'Enter a whole stock count between 0 and 1,000,000.');
        requireCondition(quantity === stock.quantity || stock.quantity === command.expected, 'The stock count changed. Reload and try again.', 409);
        quantity -= stock.quantity;
        if (!quantity) return '';
      } else {
        reason = command.reason;
        requireCondition(isQuantity(Math.abs(quantity)) && quantity !== 0 && reason.trim().length > 0 && reason.length <= 160, 'Enter a nonzero quantity and a reason.');
      }
      requireCondition(isQuantity(stock.quantity + quantity), 'Stock quantity would be invalid.');
      requireCondition(quantity > 0 || availableStock(ops, stock, now, Infinity, now) + quantity >= 0, 'Adjustment would remove reserved or quarantined stock.', 409);
      stock.quantity += quantity;
      ops.movements.push({ sku: stock.sku, quantity, reason, actor, at, bookingId });
      return `Adjusted ${stock.sku} by ${quantity}: ${reason}`;
    }
    case 'resolve': {
      const issue = ops.exceptions.find(row => row.id === command.exceptionId);
      requireCondition(issue && !issue.resolved && command.reason.trim() && command.reason.length <= 160, 'Choose an open issue and enter a resolution.');
      issue.resolved = at;
      issue.resolution = issue.kind === 'damaged' && command.retire ? 'retired'
        : command.retire ? 'removed from stock' : 'returned to available stock';
      if (command.retire) {
        const stock = getStock(ops, issue.sku);
        if (issue.kind === 'damaged') {
          const counts = stock.conditionCounts ??= { damaged: 0, repair: 0, retired: 0 };
          counts.retired += issue.quantity;
          return `Retired ${issue.quantity} × ${issue.sku}: ${command.reason}`;
        }
        const delta = -issue.quantity;
        requireCondition(isQuantity(stock.quantity + delta), 'Stock quantity would be invalid.');
        requireCondition(availableStock(ops, stock, now, Infinity, now) + delta >= 0, 'Adjustment would remove reserved or quarantined stock.', 409);
        stock.quantity += delta;
        ops.movements.push({ sku: issue.sku, quantity: delta, reason: command.reason, actor, at, bookingId: issue.bookingId });
      }
      ops.activity.push({ id: command.id, at, actor, text: `Resolved ${issue.kind} ${issue.sku}: ${command.reason}`, bookingId: issue.bookingId });
      return '';
    }
  }
}

function inventoryPhotoIds(command: Extract<InventoryCommand, { type: 'stock-details' }> & { id: string }, existing: string[]): string[] {
  const remove = command.removeInventoryPhotos ?? [];
  const count = command.inventoryPhotoCount ?? 0;
  requireCondition(Number.isInteger(count) && count >= 0 && count <= 6, 'Choose up to six inventory photos.');
  requireCondition(remove.every(id => existing.includes(id)), 'An inventory photo changed. Reload and try again.', 409);
  const kept = existing.filter(id => !remove.includes(id));
  requireCondition(kept.length + count <= 6, 'Keep up to six inventory photos. Remove an existing photo before saving more.');
  return [...kept, ...Array.from({ length: count }, (_, index) => `${command.id}-stock-${index + 1}`)];
}
