import { Workbook } from 'exceljs';
import { today } from '../../../../../lib/domain/booking';
import { requireOperationsStaff } from '../../../../../lib/operations/access';
import { invoiceBalance } from '../../../../../lib/operations/model';
import { addTrackingSheet } from '../../../../../lib/operations/tracking-sheet';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const { store } = await requireOperationsStaff();
  const { state } = await store.load();
  const date = today();
  const invoices = (state.operations?.invoices ?? []).map(invoice => ({ invoice, balance: invoiceBalance(invoice, date) }));
  const latest = new Map(invoices.map(row => [row.invoice.bookingId, row]));
  const workbook = new Workbook();
  addTrackingSheet(workbook, 'Orders',
    ['Order reference', 'Customer', 'Event date', 'Event time', 'Package', 'Booking status', 'Order total (QAR)', 'Latest invoice', 'Payment status', 'Invoice balance (QAR)'],
    [...state.bookings].sort((a, b) => b.date.localeCompare(a.date)).map(order => {
      const linked = latest.get(order.id);
      return [order.id, order.name, order.date, order.eventTime, order.packageName ?? order.packageId, order.status, order.quote,
        linked?.invoice.number, linked?.balance.status ?? (order.stockTracked ? 'Full payment simulated' : 'Uninvoiced'),
        linked ? linked.balance.balance / 100 : undefined];
    }));
  addTrackingSheet(workbook, 'Invoices',
    ['Invoice number', 'Order reference', 'Customer', 'Package', 'Issued date', 'Due date', 'Total (QAR)', 'Paid (QAR)', 'Credits (QAR)', 'Balance due (QAR)', 'Payment status'],
    [...invoices].reverse().map(({ invoice, balance }) => [
      invoice.number, invoice.bookingId, invoice.customer.name, invoice.packageName, invoice.issued, invoice.due,
      invoice.total / 100, balance.paid / 100, balance.credited / 100, balance.balance / 100, balance.status,
    ]));

  return new Response(new Uint8Array(await workbook.xlsx.writeBuffer()), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="Mini-Splash-Orders-and-Invoices-${date}.xlsx"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
