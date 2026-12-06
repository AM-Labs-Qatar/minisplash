import { parseIsoDate } from '../domain/booking';
import { qatarLocalToUtcIso } from '../domain/qatar-time';
import { onsiteSteps, type OnsiteStep } from './evidence';
import type { Operation } from './commands';
import type { Quantity, StockKind } from './model';
import { requireCondition } from './guard';

export function readOperation(form: FormData): Operation {
  const get = (key: string) => String(form.get(key) ?? '').trim();
  const id = get('operationId');
  const bookingId = get('bookingId');
  const number = (key: string) => get(key) ? Number(get(key)) : NaN;
  const quantities = (): Quantity[] => get('quantities').split('\n').filter(line => line.trim()).map(line => {
    const [sku, quantity, extra] = line.split(',').map(value => value.trim());
    requireCondition(sku && quantity && extra === undefined, 'Enter each stock line as SKU, quantity.');
    return { sku: sku.toUpperCase(), quantity: Number(quantity) };
  });
  const scheduleTime = (name: string, label: string) => {
    if (!form.has(`${name}Date`) && !form.has(`${name}Time`)) return get(name);
    const date = get(`${name}Date`);
    const time = get(`${name}Time`);
    requireCondition(parseIsoDate(date) && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time),
      `Enter a valid date and time for ${label}.`);
    return qatarLocalToUtcIso(date, time);
  };
  switch (get('operation')) {
    case 'assign-crew': return { id, type: 'assign-crew', bookingId, supervisors: form.getAll('supervisor').map(String), setup: form.getAll('setupMember').map(String) };
    case 'condition': return { id, type: 'condition', sku: get('sku').toUpperCase(), counts: { damaged: number('damaged'), repair: number('repair'), retired: number('retired') } };
    case 'import-workbook': return { id, type: 'import-workbook' };
    case 'stock': return { id, type: 'stock', item: { sku: get('sku').toUpperCase(), name: get('name'), kind: get('kind') as StockKind, low: number('low') } };
    case 'stock-details': return {
      id, type: 'stock-details', removeInventoryPhotos: form.getAll('removeInventoryPhoto').map(String), originalSku: get('originalSku') || undefined,
      quantity: form.has('quantity') ? number('quantity') : undefined,
      availableQuantity: form.has('availableQuantity') ? number('availableQuantity') : undefined,
      openingCount: form.has('openingCount') ? number('openingCount') : undefined,
      item: { sku: get('sku').toUpperCase(), name: get('name'), kind: get('kind') as StockKind, low: number('low'), ...(form.has('inventorySettings') ? { purchasePlace: get('purchasePlace'), purchasePrice: get('purchasePrice') ? number('purchasePrice') : undefined, purchaseDate: get('purchaseDate'), storageLocation: get('storageLocation'), packageIds: form.getAll('packageId').map(String), lowStockAlerts: get('lowStockAlerts') === 'on', archived: get('archived') === 'on' } : {}), ...(form.has('removeImage') ? { imageUrl: '' } : {}) },
    };
    case 'count': return { id, type: 'count', sku: get('sku').toUpperCase(), quantity: number('quantity'), expected: number('expected') };
    case 'movement': return { id, type: 'movement', sku: get('sku').toUpperCase(), quantity: number('quantity'), reason: get('reason'), bookingId: bookingId || undefined };
    case 'buffers': return { id, type: 'buffers', setup: number('setup'), turnaround: number('turnaround') };
    case 'recipe': return { id, type: 'recipe', source: get('source'), items: form.has('mappingRows') ? mappingRows(form) : quantities() };
    case 'resolve': return { id, type: 'resolve', exceptionId: get('exceptionId'), reason: get('reason'), retire: get('resolution') === 'retire' };
    case 'schedule': return { id, type: 'schedule', bookingId, schedule: { eventTime: scheduleTime('eventTime', 'Party starts'), delivery: scheduleTime('delivery', 'Delivery'), collection: scheduleTime('collection', 'Collection') }, items: get('manual') === 'yes' ? quantities() : undefined, recalculate: get('manual') === 'mapping' };
    case 'confirm': return { id, type: 'confirm', bookingId };
    case 'cancel': return { id, type: 'cancel', bookingId };
    case 'complete': return { id, type: 'complete', bookingId };
    case 'fulfil': {
      const phase = get('phase');
      requireCondition(phase === 'packed' || phase === 'delivered' || phase === 'collected', 'Choose a fulfillment step.');
      if (phase === 'packed') {
        return { id, type: 'fulfil', bookingId, phase, packedSkus: form.getAll('packedSku').map(String) };
      }
      return { id, type: 'fulfil', bookingId, phase, ...(phase === 'collected' ? { collectedSkus: form.getAll('collectedSku').map(String) } : {}) };
    }
    case 'onsite': {
      const step = get('step') as OnsiteStep;
      requireCondition(onsiteSteps.includes(step), 'Choose a party step.');
      return { id, type: 'onsite', bookingId, step, remark: get('photoRemark') || undefined, remarkSku: get('photoRemarkSku') || undefined };
    }
    case 'remark': return { id, type: 'remark', bookingId, text: [get('remarkItem') ? `Item: ${get('remarkItem')}` : '', get('remark')].filter(Boolean).join(' · ') };
    case 'return': return { id, type: 'return', bookingId, items: form.getAll('sku').map(value => String(value)).map(sku => ({ sku, quantity: number(`good-${sku}`), damaged: number(`damaged-${sku}`), missing: number(`missing-${sku}`) })) };
    case 'amend-booking': {
      const change = get('priceChange');
      requireCondition(/^-?\d{1,6}(?:\.\d{1,2})?$/.test(change), 'Enter a price adjustment in QAR, including zero if the price stays the same.');
      return { id, type: 'amend-booking', bookingId, replace: get('replaceItem'), add: get('addItem'),
        quantity: number('amendQuantity'), priceChange: Math.round(Number(change) * 100) };
    }
    case 'insurance-refund': {
      const raw = get('insuranceAmount');
      requireCondition(/^\d{1,7}(?:\.\d{1,2})?$/.test(raw), 'Enter the insurance refund amount in QAR.');
      return { id, type: 'insurance-refund', bookingId, amount: Math.round(Number(raw) * 100) };
    }
    case 'invoice': return { id, type: 'invoice', bookingId, due: get('due') };
    case 'entry': {
      const type = get('entryType');
      requireCondition(type === 'payment' || type === 'credit' || type === 'refund' || type === 'void', 'Choose a ledger action.');
      const amount = get('amount');
      requireCondition(type === 'void' || /^\d{1,7}(?:\.\d{1,2})?$/.test(amount), 'Enter a QAR amount with up to two decimal places.');
      return { id, type: 'entry', bookingId, entry: { type, amount: type === 'void' ? 0 : Math.round(Number(amount) * 100), method: get('method'), reference: get('reference'), paymentId: get('paymentId') || undefined } };
    }
    default: throw new Error('Unknown staff operation.');
  }
}

function mappingRows(form: FormData): Quantity[] {
  const skus = form.getAll('mappingSku');
  const counts = form.getAll('mappingQuantity');
  requireCondition(skus.length === counts.length, 'Choose a stock item and quantity for each component.');
  return skus.map((sku, index) => ({ sku: String(sku).trim().toUpperCase(), quantity: Number(counts[index]) }));
}
