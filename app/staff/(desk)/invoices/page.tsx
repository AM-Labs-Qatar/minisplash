import { today } from '../../../../lib/domain/booking';
import { invoiceBalance, money } from '../../../../lib/operations/model';
import { loadStaffDesk } from '../actions';

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { state } = await loadStaffDesk();
  const { view } = await searchParams;
  const invoices = (state.operations?.invoices ?? []).slice().reverse().map(invoice => ({ invoice, billing: invoiceBalance(invoice, today()) })).filter(row => view === 'overdue' ? row.billing.overdue : view === 'unpaid' ? row.billing.balance > 0 : true);
  return <div className="operations-desk"><div className="staff-page-title"><h1>Invoices</h1><p>Issued invoices, payments and outstanding balances.</p></div>
    <section className="panel"><div className="ops-links"><a href="/staff/invoices">All invoices</a><a href="/staff/invoices?view=unpaid">Outstanding</a><a href="/staff/invoices?view=overdue">Overdue</a></div>
      <div className="table-wrap"><table className="table"><thead><tr><th>Invoice</th><th>Customer / booking</th><th>Due</th><th>Invoiced</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead><tbody>
        {invoices.map(({invoice,billing}) => <tr key={invoice.number}><td><a href={`/staff/invoices/${invoice.number}/pdf`}>{invoice.number} PDF</a></td><td><a href={`/staff/bookings/${invoice.bookingId}`}>{invoice.customer.name || invoice.bookingId}</a></td><td>{invoice.due}</td><td>{money(invoice.total)}</td><td>{money(billing.paid)}</td><td>{money(billing.balance)}</td><td>{billing.status}</td></tr>)}
      </tbody></table></div>{!invoices.length && <p className="empty">No invoices in this view.</p>}
    </section></div>;
}
