import { quoteState } from '../booking/wizard';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkoutBooking } from '../booking/checkout';
import { bookingQuote, itemOpenOn, packageAvailabilityDetails, today } from '../domain/booking';
import { createTursoStore } from '../infrastructure/store/turso-store';
import { publicState, type ClubStore } from '../infrastructure/store/types';
import type { Operation } from './commands';
import { invoiceBalance, type Schedule } from './model';
import { invoicePdf } from './pdf';
import { availableStock, demand } from './stock';

const bookingA = 'MS-AAAA000001';
const bookingB = 'MS-BBBB000002';
const now = Date.now();
const date = (offset: number) => today(new Date(now + offset * 86400000));
const schedule = (offset: number, collectionOffset = offset): Schedule => ({
  eventTime: `${date(offset)}T15:00`, delivery: `${date(offset)}T14:00`, collection: `${date(collectionOffset)}T19:00`,
});
const at = (value: string) => Date.parse(value + ':00+03:00');
const slide = { sku: 'SLIDE-1', quantity: 1 };
const stock = [slide];
const actor = 'Test staff';
type Mutation<T = Operation> = T extends Operation ? Omit<T, 'id'> : never;

async function run(store: ClubStore, operation: Mutation, operationId = randomUUID(), time = now) {
  return store.operate({ id: operationId, ...operation } as Operation, actor, time);
}

async function checkout(store: ClubStore, id: string, offset: number) {
  const result = await checkoutBooking(store, {
    id, packageId: 'mini', date: date(offset), total: 1250,
    draft: {
      name: ['Sample customer'], eventTime: ['15:00'], tel: [String(50_000_000)], email: ['sample@example.test'],
      area: ['West Bay'], house: ['8'], zone: ['54'], location: ['87'], pin: ['25.28,51.53'],
      termsAccepted: ['yes'], policyVersion: ['minisplash-customer-policy-v2'],
    },
  });
  expect(result.ok).toBe(true);
}

async function withStore(test: (store: ClubStore, url: string) => Promise<void>) {
  const directory = mkdtempSync(join(tmpdir(), 'minisplash-operations-'));
  const url = `file:${join(directory, 'club.db')}`;
  const store = createTursoStore({ TURSO_DATABASE_URL: url });
  try { await test(store, url); } finally { store.close(); rmSync(directory, { recursive: true, force: true }); }
}

async function seedStock(store: ClubStore) {
  await run(store, { type: 'stock', item: { sku: slide.sku, name: 'Slide', kind: 'equipment', low: 0 } });
  await run(store, { type: 'movement', sku: slide.sku, quantity: 1, reason: 'Initial count' });
}

describe('catalog and inventory', () => {
  it('seeds catalog SKUs without losing existing counts and reserves only selected options', () => withStore(async (legacy, url) => {
    await seedStock(legacy);
    const store = createTursoStore({ TURSO_DATABASE_URL: url }, true);
    try {
      const loaded = await store.load();
      const first = await store.save(loaded.version, loaded.state);
      const ops = first.state.operations!;
      const bubble = ops.stock.find(item => item.name === 'Bubble Liquid')!;
      const foam = ops.stock.find(item => item.name === 'Foam Liquid')!;
      expect(bubble.sku).not.toEqual(foam.sku);
      expect(ops.recipes['item:Bubble Machine']).toContainEqual({ sku: bubble.sku, quantity: 1 });
      expect(ops.recipes['item:Foam Machine']).toContainEqual({ sku: foam.sku, quantity: 1 });
      expect(ops.stock.filter(item => item.name === 'Slide')).toEqual([
        { sku: slide.sku, name: 'Slide', kind: 'equipment', low: 0, quantity: 1 },
      ]);
      expect(ops.recipes['item:Slide']).toEqual([slide]);
      expect(ops.recipes['item:Bubble Machine (1 bottle)']).toEqual(ops.recipes['item:Bubble Machine']);
      expect(ops.recipes['item:Face Painting']).toEqual([]);
      const turbo = ops.stock.find(item => item.name === 'Turbo Slide')!;
      const double = ops.stock.find(item => item.name === 'Double Water Slide')!;
      const selected = demand({
        id: bookingA, date: date(10), packageId: 'lets', status: 'Requested',
        inventorySources: [{ key: 'item:Turbo Slide', quantity: 1 }, { key: 'item:Slide', quantity: 1 }],
      }, ops);
      expect(selected).toContainEqual({ sku: turbo.sku, quantity: 1 });
      expect(selected).not.toContainEqual({ sku: double.sku, quantity: 1 });

      const count = { type: 'count', sku: turbo.sku, expected: 0, quantity: 2 } as const;
      const id = randomUUID();
      await run(store, count, id);
      await run(store, count, id);
      await expect(run(store, { ...count, quantity: 3 })).rejects.toThrow('stock count changed');
      const saved = (await store.load()).state.operations!;
      expect(saved.stock.find(item => item.sku === turbo.sku)?.quantity).toBe(2);
      expect(saved.movements.filter(item => item.sku === turbo.sku)).toHaveLength(1);
    } finally { store.close(); }
  }));

  it('adds stock with a starting count and carries SKU edits through existing bookings', () => withStore(async store => {
    const original = { sku: 'SLIDE-OLD', name: 'Slide', kind: 'equipment', low: 0 } as const;
    await run(store, { type: 'stock-details', item: original, openingCount: 2 });
    await expect(run(store, { type: 'stock-details', item: original, openingCount: 3 })).rejects.toThrow('already in use');
    await run(store, { type: 'recipe', source: 'item:Slide', items: [{ sku: original.sku, quantity: 1 }] });
    await checkout(store, bookingA, 10);
    await run(store, { type: 'schedule', bookingId: bookingA, schedule: schedule(10), items: [{ sku: original.sku, quantity: 1 }] });
    await run(store, { type: 'confirm', bookingId: bookingA });

    const sku = 'SLIDE-NEW';
    const { state } = await run(store, { type: 'stock-details', originalSku: original.sku, item: { ...original, sku } });
    const ops = state.operations!;
    expect(ops.stock[0]).toMatchObject({ sku, quantity: 2 });
    expect(ops.movements[0]).toMatchObject({ sku, quantity: 2, reason: 'Starting stock' });
    expect(ops.recipes['item:Slide']).toEqual([{ sku, quantity: 1 }]);
    expect(ops.reservations[0]?.items).toEqual([{ sku, quantity: 1 }]);
    expect(state.bookings[0]?.inventoryOverride).toEqual([{ sku, quantity: 1 }]);
  }));

  it('keeps damaged and missing stock quarantined until recorded resolution', () => withStore(async store => {
    await checkout(store, bookingA, 10);
    await seedStock(store);
    await run(store, {type:'movement', sku:slide.sku, quantity:1, reason:'Second slide'});
    await run(store, {type:'schedule', bookingId:bookingA, schedule:schedule(10), items:[{sku:slide.sku,quantity:2}]});
    await run(store, {type:'confirm', bookingId:bookingA});
    const pack = { type: 'fulfil', bookingId: bookingA, phase: 'packed' } as const;
    await expect(run(store, { ...pack, packedSkus: ['OTHER-SKU'] })).rejects.toThrow('Check off every reserved item');
    expect((await store.load()).state.operations!.reservations[0]?.phase).toBe('reserved');
    await run(store, { ...pack, packedSkus: [slide.sku] });
    await run(store, { type: 'fulfil', bookingId: bookingA, phase: 'delivered' });
    for (const step of ['setup', 'party-start', 'party-end'] as const) {
      const jpeg = '/9j/2Q==';
      await store.operate({ id: randomUUID(), type: 'onsite', bookingId: bookingA, step, photoHash: createHash('sha256').update(jpeg).digest('hex') }, actor, now, undefined, jpeg);
    }
    await run(store, { type: 'fulfil', bookingId: bookingA, phase: 'collected' });
    const result = await run(store, {type:'return',bookingId:bookingA,items:[{sku:slide.sku,quantity:0,damaged:1,missing:1}]});
    const ops = result.state.operations!;
    expect(availableStock(ops,ops.stock[0]!,now + 1,now + 2,now)).toBe(0);
    const damaged = ops.exceptions.find(row => row.kind === 'damaged')!;
    const repaired = await run(store, {type:'resolve',exceptionId:damaged.id,reason:'Patched and inspected',retire:false});
    const repairedOps = repaired.state.operations!;
    expect(availableStock(repairedOps,repairedOps.stock[0]!,now + 1,now + 2,now)).toBe(1);
    expect(repairedOps.exceptions.filter(row => !row.resolved)).toHaveLength(1);
  }));
});

describe('billing', () => {
  it('auto-invoices at checkout, posts Card online, and survives a database reopen', () => withStore(async (store, url) => {
    await checkout(store, bookingA, 10);
    const before = await store.load();
    expect(before.state.bookings[0]).toMatchObject({ id: bookingA, eventTime: '15:00', delivery: { fee: 100 } });
    const invoice = before.state.operations!.invoices[0]!;
    expect(invoice.number).toBe('MSI-000001');
    expect(invoice.lines).toEqual(before.state.bookings[0]!.lines);
    expect(invoice.entries[0]).toMatchObject({ type: 'payment', method: 'Card online' });
    expect(invoiceBalance(invoice, date(10))).toMatchObject({ status: 'Settled', balance: 0, paid: invoice.total });
    await expect(run(store, { type: 'invoice', bookingId: bookingA, due: date(10) })).rejects.toThrow('already has an invoice');
    const reopened = createTursoStore({ TURSO_DATABASE_URL: url });
    try {
      const persisted = await reopened.load();
      const saved = persisted.state.operations!.invoices[0]!;
      expect(saved.entries).toHaveLength(1);
      expect(publicState(persisted.state)).not.toHaveProperty('operations');
      const pdf = await invoicePdf(saved);
      expect(pdf.subarray(0,5).toString()).toBe('%PDF-');
      if (process.env.MINISPLASH_TEST_INVOICE_PATH) writeFileSync(process.env.MINISPLASH_TEST_INVOICE_PATH, pdf);
    } finally { reopened.close(); }
  }));

  it('traces credit, refund and void entries against the frozen invoice', () => withStore(async store => {
    await checkout(store, bookingA, 10);
    const loaded = await store.load();
    const card = loaded.state.operations!.invoices[0]!.entries.find(row => row.type === 'payment')!;
    await expect(run(store,{type:'entry',bookingId:bookingA,entry:{type:'void',amount:0,reference:'Wrong invoice'}})).rejects.toThrow('Refund recorded payments');
    await run(store,{type:'entry',bookingId:bookingA,entry:{type:'credit',amount:125000,reference:'Cancelled charge'}});
    const refund = {type:'entry',bookingId:bookingA,entry:{type:'refund',amount:card.amount,reference:'Refund A',paymentId:card.id}} as const;
    await run(store,refund);
    await expect(run(store,refund)).rejects.toThrow('already been recorded');
    const final = await run(store,{type:'entry',bookingId:bookingA,entry:{type:'void',amount:0,reference:'Invoice replaced'}});
    const invoice = final.state.operations!.invoices[0]!;
    expect(invoice.entries.map(row => row.type)).toEqual(['payment','credit','refund','void']);
    expect(invoiceBalance(invoice,date(10))).toMatchObject({voided:true,balance:0,paid:0});
    expect(invoice.total).toBe(125000);
    expect(final.state.bookings[0]!.status).toBe('Requested');
  }));
});

describe('fulfillment', () => {
  it('updates the reservation and invoice together when management replaces a booking item', () => withStore(async store => {
    await seedStock(store);
    await run(store, { type: 'stock', item: { sku: 'CASTLE', name: 'Castle Bounce', kind: 'equipment', low: 0 } });
    await run(store, { type: 'movement', sku: 'CASTLE', quantity: 1, reason: 'Initial count' });
    await checkout(store, bookingA, 10);
    const loaded = await store.load();
    const booking = loaded.state.bookings.find(row => row.id === bookingA)!;
    booking.inventorySources = [{ key: 'item:Slide', quantity: 1 }];
    loaded.state.operations!.recipes['item:Slide'] = [slide];
    loaded.state.operations!.recipes['item:Castle Bounce'] = [{ sku: 'CASTLE', quantity: 1 }];
    await store.save(loaded.version, loaded.state);
    await run(store, { type: 'schedule', bookingId: bookingA, schedule: schedule(10) });
    await run(store, { type: 'confirm', bookingId: bookingA });
    const invoiceBefore = (await store.load()).state.operations!.invoices[0]!;
    await run(store, { type: 'amend-booking', bookingId: bookingA, replace: 'Slide', add: 'Castle Bounce', quantity: 1, priceChange: 5000 });
    const amended = (await store.load()).state;
    expect(amended.operations!.reservations[0]!.items).toEqual([{ sku: 'CASTLE', quantity: 1 }]);
    expect(amended.operations!.invoices[0]).toMatchObject({ number: invoiceBefore.number, total: invoiceBefore.total + 5000 });
    expect(amended.bookings.find(row => row.id === bookingA)?.quote).toBe((invoiceBefore.total + 5000) / 100);
    await run(store, { type: 'amend-booking', bookingId: bookingA, replace: '', add: 'Slide', quantity: 1, priceChange: 0 });
    await run(store, { type: 'amend-booking', bookingId: bookingA, replace: 'Castle Bounce', add: '', quantity: 1, priceChange: -5000 });
    const revised = (await store.load()).state.operations!;
    expect(revised.reservations[0]!.items).toContainEqual(slide);
    expect(revised.reservations[0]!.items.some(item => item.sku === 'CASTLE')).toBe(false);
    expect(revised.invoices[0]).toMatchObject({ number: invoiceBefore.number, total: invoiceBefore.total });
  }));

  it('records a partial insurance refund on the invoice exactly once', () => withStore(async store => {
    await checkout(store, bookingA, 10);
    const loaded = await store.load();
    loaded.state.bookings.find(row => row.id === bookingA)!.status = 'Completed';
    await store.save(loaded.version, loaded.state);
    const invoice = (await store.load()).state.operations!.invoices[0]!;
    const balance = invoiceBalance(invoice, date(10)).balance;
    if (balance) await run(store, { type: 'entry', bookingId: bookingA, entry: { type: 'payment', method: 'Cash', reference: 'Test cash', amount: balance } });
    await expect(run(store, { type: 'insurance-refund', bookingId: bookingA, amount: 25001 })).rejects.toThrow('original insurance charge');
    await run(store, { type: 'insurance-refund', bookingId: bookingA, amount: 10000 });
    await run(store, { type: 'insurance-refund', bookingId: bookingA, amount: 10000 });
    const updated = (await store.load()).state.operations!.invoices[0]!;
    expect(invoiceBalance(updated, date(10))).toMatchObject({ credited: 10000, paid: invoice.total - 10000, refundDue: 0, balance: 0 });
    expect(updated.entries.filter(entry => entry.type === 'refund')).toMatchObject([{ amount: 10000 }]);
  }));

  it('names the invalid schedule field and preserves the booking', () => withStore(async store => {
    await seedStock(store);
    await checkout(store, bookingA, 10);
    const before = await store.load();
    for (const [field, label] of [
      ['eventTime', 'Party starts'],
      ['delivery', 'Delivery'],
      ['collection', 'Collection'],
    ] as const) {
      await expect(run(store, {
        type: 'schedule', bookingId: bookingA, schedule: { ...schedule(10), [field]: '' },
      })).rejects.toThrow(`Enter a valid date and time for ${label}.`);
    }
    expect(await store.load()).toEqual(before);
  }));

  it('reserves the last shared unit only once and leaves a conflicting confirmed reschedule unchanged', () => withStore(async (store, url) => {
    await checkout(store, bookingA, 10);
    await checkout(store, bookingB, 11);
    await seedStock(store);
    await run(store, { type: 'schedule', bookingId: bookingA, schedule: schedule(10, 11), items: stock });
    await run(store, { type: 'schedule', bookingId: bookingB, schedule: schedule(11), items: stock });
    const other = createTursoStore({ TURSO_DATABASE_URL: url });
    try {
      await other.load();
      const result = await Promise.allSettled([
        run(store, { type: 'confirm', bookingId: bookingA }),
        run(other, { type: 'confirm', bookingId: bookingB }),
      ]);
      expect(result.filter(row => row.status === 'fulfilled')).toHaveLength(1);
      expect(result.find(row => row.status === 'rejected')).toMatchObject({ reason: { message: 'Insufficient available stock for Slide.' } });
      const first = (await store.load()).state.operations!.reservations[0]!;
      const pending = first.bookingId === bookingA ? bookingB : bookingA;
      const pendingSchedule = pending === bookingA ? schedule(10, 11) : schedule(11);
      await expect(run(store, { type: 'confirm', bookingId: pending })).rejects.toThrow('Insufficient available stock');
      await run(store, { type: 'schedule', bookingId: pending, schedule: schedule(12), items: stock });
      await run(store, { type: 'confirm', bookingId: pending });
      const beforeConflict = await store.load();
      await expect(run(store, { type: 'schedule', bookingId: pending, schedule: pendingSchedule })).rejects.toThrow('Insufficient available stock');
      expect(await store.load()).toEqual(beforeConflict);
      await run(store, { type: 'cancel', bookingId: first.bookingId });
      await run(store, { type: 'schedule', bookingId: pending, schedule: pendingSchedule });
      expect((await store.load()).state.operations!.reservations.find(row => row.bookingId === first.bookingId)!.phase).toBe('released');
    } finally { other.close(); }
  }));

  it('issues supplies once and restores equipment only after inspection and turnaround', () => withStore(async store => {
    await checkout(store, bookingA, 10);
    await seedStock(store);
    await run(store, { type: 'stock', item: { sku: 'WIPES', name: 'Wipes', kind: 'consumable', low: 1 } });
    const receive = { type: 'movement', sku: 'WIPES', quantity: 3, reason: 'Received' } as const;
    const receiveId = randomUUID();
    await run(store, receive, receiveId);
    await run(store, receive, receiveId);
    await run(store, { type: 'buffers', setup: 30, turnaround: 60 });
    await run(store, { type: 'schedule', bookingId: bookingA, schedule: schedule(10), items: [...stock, { sku: 'WIPES', quantity: 2 }] });
    await run(store, { type: 'confirm', bookingId: bookingA });
    await run(store, { type: 'fulfil', bookingId: bookingA, phase: 'packed', packedSkus: [slide.sku, 'WIPES'] });
    const delivery = at(schedule(10).delivery);
    const dispatch = { type: 'fulfil', bookingId: bookingA, phase: 'delivered' } as const;
    const dispatchId = randomUUID();
    await run(store, dispatch, dispatchId, delivery);
    await run(store, dispatch, dispatchId, delivery);
    await expect(run(store, dispatch, randomUUID(), delivery)).rejects.toThrow('preceding fulfillment');
    await expect(run(store, { type: 'fulfil', bookingId: bookingA, phase: 'collected' })).rejects.toThrow('event end');
    for (const step of ['setup', 'party-start', 'party-end'] as const) {
      const jpeg = '/9j/2Q==';
      await store.operate({ id: randomUUID(), type: 'onsite', bookingId: bookingA, step, photoHash: createHash('sha256').update(jpeg).digest('hex') }, actor, now, undefined, jpeg);
    }
    await run(store, { type: 'fulfil', bookingId: bookingA, phase: 'collected' });
    const returned = at(schedule(10).collection);
    await run(store, { type: 'return', bookingId: bookingA, items: [{ ...slide, damaged: 0, missing: 0 }] }, randomUUID(), returned);
    const ops = (await store.load()).state.operations!;
    expect(ops.stock.find(item => item.sku === 'WIPES')!.quantity).toBe(1);
    const equipment = ops.stock.find(item => item.sku === slide.sku)!;
    expect(availableStock(ops, equipment, returned, returned + 1, returned)).toBe(0);
    expect(availableStock(ops, equipment, returned + 3600000, returned + 3600001, returned)).toBe(1);
  }));

  it('adds component quantities from package and selected items only and honors staff blocks', () => withStore(async store => {
    await checkout(store, bookingA, 10);
    const initial = await store.load();
    const booking = initial.state.bookings[0]!;
    const sources = booking.inventorySources!;
    expect(sources.some(row => row.key === 'item:Slide')).toBe(true);
    await run(store, { type: 'stock', item: { sku: slide.sku, name: 'Slide', kind: 'equipment', low: 0 } });
    await run(store, { type: 'movement', sku: slide.sku, quantity: 3, reason: 'Initial count' });
    for (const source of sources) {
      await run(store, { type: 'recipe', source: source.key, items: source.key === 'item:Slide' ? stock : [] });
    }
    await run(store, { type: 'recipe', source: 'item:Unselected slide', items: [{sku: slide.sku, quantity: 10}] });
    await run(store, { type: 'recipe', source: 'package:mini', items: [{sku: slide.sku, quantity: 2}] });
    const current = await store.load();
    await store.setAvailability(current.version, {changes: [{date: date(10), before: {closed:false, packages:[], items:[]}, after: {closed:false, packages:[], items:['slide']}}]});
    await expect(run(store, {type:'schedule', bookingId: bookingA, schedule: schedule(10)})).rejects.toThrow('Staff availability blocks');
    const moved = await run(store, {type:'schedule', bookingId: bookingA, schedule: schedule(11)});
    expect(moved.state.bookings[0]!.date).toBe(date(11));
    const confirmed = await run(store, {type:'confirm', bookingId: bookingA});
    expect(confirmed.state.operations!.reservations[0]!.items).toEqual([{sku: slide.sku, quantity: 3}]);
  }));
});

it('imports real stock once and reserves it atomically after a full demo checkout', () => withStore(async store => {
  const imported = await run(store, { type: 'import-workbook' });
  const inventory = imported.state.operations!;
  expect(inventory.workbookUsage).toHaveLength(27);
  expect(inventory.stock.find(item => item.name === 'Bubble Machine')).toMatchObject({ quantity: 6, conditionCounts: { repair: 1, retired: 3 } });
  expect(inventory.stock.find(item => item.name === 'Double Water Slide')).toMatchObject({ quantity: 2, conditionCounts: { retired: 2 } });
  expect((await run(store, { type: 'import-workbook' })).version).toBe(imported.version);

  const event = date(15);
  const customer = quoteState(publicState(imported.state));
  const pkg = customer.packages.find(item => item.id === 'custom')!;
  const fixed = customer.packages.find(item => item.id === 'lets')!;
  const reasons = packageAvailabilityDetails(fixed, customer, event);
  expect(reasons.available).toBe(false);
  expect(reasons.sources).not.toContainEqual(['package:lets', 'Not enough setup stock']);
  expect(reasons.sources).toContainEqual(['item:Rainbow Sprinkler', 'Not enough bookable stock']);
  const draft = {
    name: ['Sample customer'], eventTime: ['15:00'], tel: [String(50_000_000)], email: ['sample@example.test'],
    area: ['West Bay'], house: ['8'], zone: ['54'], location: ['87'], pin: ['25.28,51.53'],
    termsAccepted: ['yes'], policyVersion: ['minisplash-customer-policy-v2'],
    'opt-basics': ['Turbo Slide', 'Castle Bounce'], 'opt-features': ['Small MiniSplash'],
  };
  expect(itemOpenOn(customer, event, 'Small MiniSplash')).toBe(true);
  expect(itemOpenOn(customer, event, 'Double Water Slide')).toBe(false);
  const slide = inventory.stock.find(item => item.name === 'Double Water Slide')!;
  const inspected = await run(store, { type: 'condition', sku: slide.sku, counts: { damaged: 0, repair: 1, retired: 0 } });
  expect(itemOpenOn(quoteState(publicState(inspected.state)), event, 'Double Water Slide')).toBe(true);
  expect(inspected.state.operations!.stock.find(item => item.sku === slide.sku)?.quantity).toBe(2);
  const { total, errors } = bookingQuote(pkg, customer, draft, event);
  expect(errors).toEqual([]);
  const request = { packageId: 'custom', date: event, draft, total };
  const underpaid = await checkoutBooking(store, { ...request, total: total / 2, id: bookingA });
  expect(underpaid.ok).toBe(false);
  const outcomes = await Promise.all([bookingA, bookingB].map(id => checkoutBooking(store, { ...request, id })));
  expect(outcomes.filter(result => result.ok)).toHaveLength(1);
  const confirmed = (await store.load()).state;
  expect(confirmed.bookings).toHaveLength(1);
  const booking = confirmed.bookings[0]!;
  expect(booking.status).toBe('Confirmed');
  expect(itemOpenOn(quoteState(publicState(confirmed)), event, 'Small MiniSplash')).toBe(false);
  expect(itemOpenOn(quoteState(publicState(confirmed)), event, 'Turbo Slide')).toBe(true);
  await expect(run(store, { type: 'fulfil', bookingId: booking.id, phase: 'packed', packedSkus: [] })).rejects.toThrow('schedule');
  const cancelled = await run(store, { type: 'cancel', bookingId: booking.id });
  expect(itemOpenOn(quoteState(publicState(cancelled.state)), event, 'Small MiniSplash')).toBe(true);
}));

it('saves on-site evidence and remarks with private attachment lookups', () => withStore(async store => {
  await checkout(store, bookingA, 10);
  await seedStock(store);
  await run(store, { type: 'schedule', bookingId: bookingA, schedule: schedule(10), items: [slide] });
  await run(store, { type: 'confirm', bookingId: bookingA });
  await run(store, { type: 'fulfil', bookingId: bookingA, phase: 'packed', packedSkus: [slide.sku] });
  await run(store, { type: 'fulfil', bookingId: bookingA, phase: 'delivered' });
  await expect(run(store, { type: 'onsite', bookingId: bookingA, step: 'party-start' })).rejects.toThrow('preceding');
  const jpeg = '/9j/2Q==';
  const photoHash = createHash('sha256').update(jpeg).digest('hex');
  const photoId = randomUUID();
  await store.operate({ id: photoId, type: 'onsite', bookingId: bookingA, step: 'setup', photoHash }, actor, now, undefined, jpeg);
  await expect(run(store, { type: 'onsite', bookingId: bookingA, step: 'party-start' })).rejects.toThrow('photo');
  for (const step of ['party-start', 'party-end'] as const) {
    await store.operate({ id: randomUUID(), type: 'onsite', bookingId: bookingA, step, photoHash }, actor, now, undefined, jpeg);
  }
  await run(store, { type: 'fulfil', bookingId: bookingA, phase: 'collected' });
  const remark = { id: randomUUID(), type: 'remark' as const, bookingId: bookingA, text: 'Inspect slide', photoHash };
  await store.operate(remark, actor, now, undefined, jpeg);
  await store.operate(remark, actor, now, undefined, jpeg);
  const { state } = await store.load();
  const booking = state.bookings.find(row => row.id === bookingA)!;
  expect(Object.keys(booking.visit!)).toEqual(['arrival', 'setup', 'party-start', 'party-end', 'collection']);
  expect(booking.remarks).toHaveLength(1);
  expect(await store.getBookingPhoto(bookingA, photoId)).toBe(jpeg);
  expect(await store.getBookingPhoto(bookingB, photoId)).toBeNull();
  expect(JSON.stringify(publicState(state))).not.toContain('Inspect slide');
  expect(JSON.stringify(state)).not.toContain(jpeg);
}));
