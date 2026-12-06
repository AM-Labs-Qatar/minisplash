import { chairOptionLabel } from '../domain/catalog';
import type { Invoice, Source } from './model';

const accountCharge = /^(?:refundable insurance|insurance|package discount|service and staff|delivery to .+|booking change: .+)$/i;

function itemNames(invoice: Invoice, sources: Source[]) {
  const counts = new Map<string, number>();
  for (const { key, quantity } of sources) {
    if (!key.startsWith('item:')) continue;
    const name = chairOptionLabel(key.slice(5));
    counts.set(name, (counts.get(name) ?? 0) + quantity);
  }
  if (counts.size) return [...counts].map(([name, qty]) => qty > 1 ? `${name} × ${qty}` : name);

  const names = new Set(invoice.selections.flatMap(selection => {
    if (selection.startsWith('Add-on: ')) return [selection.slice(8)];
    const colon = selection.indexOf(': ');
    if (colon < 0 || selection.startsWith('Extra chairs: ')) return [selection];
    return selection.slice(colon + 2).split(', ');
  }));
  for (const { name } of invoice.lines) {
    if (name !== invoice.packageName && !accountCharge.test(name)) names.add(name);
  }
  return [...names].map(chairOptionLabel);
}

export function invoicePresentation(invoice: Invoice, sources: Source[] = [], deliveryZone?: 'inside' | 'outside') {
  const extras = new Set(invoice.selections.filter(value => value.startsWith('Add-on: ')).map(value => value.slice(8)));
  const accountRows = invoice.lines.filter(({ name }) => accountCharge.test(name));
  const activityRows = invoice.lines.filter(row => !accountRows.includes(row));
  const packageLine = activityRows.find(row => row.name === invoice.packageName)
    ?? activityRows.find(row => row.name === 'Booking');
  const includedRows = packageLine ? [packageLine] : activityRows.filter(row => !extras.has(row.name));
  const additionalRows = activityRows.filter(row => !includedRows.includes(row));
  const sum = (rows: Invoice['lines']) => rows.reduce((total, row) => total + Math.round((row.amount ?? 0) * 100), 0) / 100;
  const charges = additionalRows.length ? [{ name: 'Add-ons', amount: sum(additionalRows) }, ...accountRows] : accountRows;
  return {
    packageCharge: { name: invoice.packageName, amount: sum(includedRows) },
    items: itemNames(invoice, sources),
    charges: charges.map(charge => {
      if (!/^delivery to /i.test(charge.name)) return charge;
      const zone = deliveryZone ?? (charge.amount === 100 ? 'inside' : charge.amount === 150 ? 'outside' : undefined);
      return { ...charge, name: zone ? `Delivery ${zone} Doha` : 'Delivery' };
    }),
  };
}
