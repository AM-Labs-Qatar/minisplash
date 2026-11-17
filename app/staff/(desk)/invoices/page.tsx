import { today } from '../../../../lib/domain/booking';
import { invoiceBalance, money } from '../../../../lib/operations/model';
import { staffDate } from '../../../../lib/staff/desk';
import { loadStaffDesk } from '../actions';
import { InvoicesDesk, type InvoiceDeskRow } from './invoices-desk';

export const metadata = { title: 'Invoices · Staff desk' };

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; q?: string }>;
}) {
  const { state } = await loadStaffDesk();
  const { view, q = '' } = await searchParams;
  const now = today();
  const initialView = view === 'overdue' || view === 'unpaid' ? view : 'all';
  const rows: InvoiceDeskRow[] = (state.operations?.invoices ?? [])
    .slice()
    .reverse()
    .map((invoice) => {
      const billing = invoiceBalance(invoice, now);
      return {
        number: invoice.number,
        bookingId: invoice.bookingId,
        customerName: invoice.customer.name,
        customerTel: invoice.customer.tel,
        customerEmail: invoice.customer.email,
        due: invoice.due,
        dueLabel: staffDate(invoice.due),
        totalLabel: money(invoice.total),
        paidLabel: money(billing.paid),
        balanceLabel: money(billing.balance),
        status: billing.status,
        balance: billing.balance,
        overdue: billing.overdue,
      };
    });

  return <InvoicesDesk rows={rows} initialView={initialView} initialQuery={q} />;
}
