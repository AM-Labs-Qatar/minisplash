import { Workbook } from 'exceljs';
import { addTrackingSheet } from '../../../../../lib/operations/tracking-sheet';
import { today } from '../../../../../lib/domain/booking';
import { requireOperationsStaff } from '../../../../../lib/operations/access';
import { inventoryCategories } from '../../../../../lib/operations/inventory-categories';
import { inventoryUsage } from '../../../../../lib/operations/inventory-usage';
import { emptyOperations } from '../../../../../lib/operations/model';
import { availableStock } from '../../../../../lib/operations/stock';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const { store } = await requireOperationsStaff();
  const { state } = await store.load();
  const ops = state.operations ?? emptyOperations();
  const now = Date.now();
  const workbook = new Workbook();
  const { log, summaries } = inventoryUsage(ops, state.bookings);
  const nameOf = (sku: string) => summaries.get(sku)?.name ?? sku;


  const stock = [...summaries.values()].sort((a, b) => a.name.localeCompare(b.name));
  addTrackingSheet(workbook, 'Stock counts', ['SKU', 'Item', 'Categories', 'Type', 'Total stock', 'Free now', 'Damaged', 'In repair', 'Retired', 'Low stock alert', 'Workbook listed count', 'Workbook condition', 'Workbook notes'],
    stock.map(item => [
      item.sku, item.name, inventoryCategories(item).join(', '), item.kind === 'equipment' ? 'Reusable' : 'Supply',
      item.quantity, Math.max(0, availableStock(ops, item, now, now + 1, now)), item.conditionCounts?.damaged ?? 0, item.conditionCounts?.repair ?? 0, item.conditionCounts?.retired ?? 0, item.low,
      item.workbook?.listed, item.workbook?.condition, item.workbook?.notes,
    ]));
  addTrackingSheet(workbook, 'Usage summary', ['SKU', 'Item', 'Categories', 'Units ordered', 'Units used', 'Events used at'],
    [...stock].sort((a, b) => b.used - a.used || a.name.localeCompare(b.name))
      .map(item => [item.sku, item.name, inventoryCategories(item).join(', '), item.ordered, item.used, item.events.size]));
  addTrackingSheet(workbook, 'Usage log', ['Event date', 'Reference', 'Source', 'SKU', 'Item', 'Units', 'Status', 'Ready', 'Damaged', 'Missing'],
    log.map(row => [row.date, row.ref, row.historical ? 'Workbook' : 'Booking', row.sku, nameOf(row.sku), row.quantity, row.phase,
      row.inspection?.quantity, row.inspection?.damaged, row.inspection?.missing]));
  addTrackingSheet(workbook, 'Stock history', ['Time (UTC)', 'SKU', 'Item', 'Quantity change', 'Reason', 'Recorded by', 'Booking'],
    [...ops.movements].reverse().map(row => [row.at, row.sku, nameOf(row.sku), row.quantity, row.reason, row.actor, row.bookingId]));
  addTrackingSheet(workbook, 'Damage and loss', ['SKU', 'Item', 'Quantity', 'Issue', 'Booking', 'Resolved at (UTC)'],
    ops.exceptions.map(row => [row.sku, nameOf(row.sku), row.quantity, row.kind, row.bookingId, row.resolved]));

  const file = await workbook.xlsx.writeBuffer();
  return new Response(new Uint8Array(file), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="Mini-Splash-Inventory-${today(new Date(now))}.xlsx"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
