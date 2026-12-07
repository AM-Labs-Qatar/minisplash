import { expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createMemoryStore } from '../infrastructure/store/memory-store';

it('persists item purchasing, storage and package labels with a stock adjustment', async () => {
 const store = createMemoryStore();
 try {
  const item = {sku:'TEST-RECORD', name:'Test item', kind:'equipment' as const, low:0};
  await store.operate({id:randomUUID(),type:'stock-details',item,openingCount:5},'Manager');
  const snapshot = await store.load();
  const packageId = snapshot.state.packages[0]!.id;
  await store.operate({id:randomUUID(),type:'stock-details',originalSku:item.sku,quantity:7,item:{...item,purchasePlace:'Doha shop',purchasePrice:120.50,purchaseDate:'2026-11-30',storageLocation:'Shelf A',packageIds:[packageId]}},'Manager');
  const {state} = await store.load();
  expect(state.operations!.stock.find(row => row.sku===item.sku)).toMatchObject({quantity:7,purchasePlace:'Doha shop',purchasePrice:120.50,storageLocation:'Shelf A',packageIds:[packageId]});
  await store.operate({id:randomUUID(),type:'condition',sku:item.sku,counts:{damaged:0,repair:0,retired:2},remark:'Two units retired.'},'Manager');
  await store.operate({id:randomUUID(),type:'stock-details',originalSku:item.sku,quantity:4,item},'Manager');
  expect((await store.load()).state.operations!.stock.find(row => row.sku===item.sku)).toMatchObject({
    quantity:4, conditionCounts:{damaged:0,repair:0,retired:2}, conditionRemark:'Two units retired.',
  });
  await expect(store.operate({id:randomUUID(),type:'stock-details',originalSku:item.sku,quantity:1,item},'Manager')).rejects.toThrow('Total stock cannot be lower');
  expect(state.operations!.movements.at(-1)).toMatchObject({quantity:2,actor:'Manager'});
  await expect(store.operate({id:randomUUID(),type:'stock-details',originalSku:item.sku,item:{...item,purchasePrice:-1}},'Manager')).rejects.toThrow('purchase price');
  await expect(store.operate({id:randomUUID(),type:'stock-details',originalSku:item.sku,item:{...item,packageIds:['unknown']}},'Manager')).rejects.toThrow('existing package');
 } finally {store.close();}
});
