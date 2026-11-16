import { createHash, randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { createMemoryStore } from '../infrastructure/store/memory-store';
import { publicState } from '../infrastructure/store/types';
import { inventoryImagePath } from './evidence';

it('publishes an uploaded inventory image and replaces it without storing bytes in the public catalog', async () => {
  const store = createMemoryStore();
  try {
    const jpeg = '/9j/2Q==';
    const photoHash = createHash('sha256').update(jpeg).digest('hex');
    const id = randomUUID();
    const item = { sku: 'SLIDE', name: 'Slide', kind: 'equipment' as const, low: 0 };
    const add = { id, type: 'stock-details' as const, item: { ...item, imageUrl: inventoryImagePath(id) }, openingCount: 1, photoHash };

    await expect(store.operate(add, 'Staff')).rejects.toThrow('photo could not be saved');
    const added = await store.operate(add, 'Staff', undefined, undefined, jpeg);
    expect(publicState(added.state).itemImages?.Slide).toBe(inventoryImagePath(id));
    expect(JSON.stringify(added.state)).not.toContain(jpeg);
    expect(await store.getInventoryPhoto(id)).toBe(jpeg);
    expect(await store.getBookingPhoto('inventory', id)).toBeNull();

    await store.operate({ id: randomUUID(), type: 'stock-details', item, originalSku: item.sku }, 'Staff');
    expect(await store.getInventoryPhoto(id)).toBe(jpeg);

    const replacement = randomUUID();
    const updated = await store.operate({
      id: replacement, type: 'stock-details', item: { ...item, imageUrl: inventoryImagePath(replacement) },
      originalSku: item.sku, photoHash,
    }, 'Staff', undefined, undefined, jpeg);
    expect(publicState(updated.state).itemImages?.Slide).toBe(inventoryImagePath(replacement));
    expect(await store.getInventoryPhoto(id)).toBeNull();
    expect(await store.getInventoryPhoto(replacement)).toBe(jpeg);

    const removed = await store.operate({
      id: randomUUID(), type: 'stock-details', item: { ...item, imageUrl: '' }, originalSku: item.sku,
    }, 'Staff');
    expect(publicState(removed.state).itemImages?.Slide).toBeUndefined();
    expect(await store.getInventoryPhoto(replacement)).toBeNull();
  } finally {
    store.close();
  }
});
