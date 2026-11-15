import { today } from '../../../../lib/domain/booking';
import { invoiceBalance, money } from '../../../../lib/operations/model';
import { loadStaffDesk } from '../actions';

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { state } = await loadStaffDesk();
  const { view } = await searchParams;
  const invoices = (state.operations?.invoices ?? []).slice().reverse().map(invoice => ({ invoice, billing: invoiceBalance(invoice, today()) })).filter(row => view === 'overdue' ? row.billing.overdue : view === 'unpaid' ? row.billing.balance > 0 : true);
  const tabs = [['all', 'All invoices'], ['unpaid', 'Outstanding'], ['overdue', 'Overdue']] as const;
  const active = view === 'unpaid' || view === 'overdue' ? view : 'all';
  return <div className="operations-desk">
    <div className="staff-page-title inventory-stock-heading"><h1>Invoices</h1>
      <a className="button small light" href="/staff/invoices/export" download>Export orders &amp; invoices</a>
    </div>
    <nav className="inventory-jump inventory-tabs" aria-label="Filter invoices">
      {tabs.map(([key, label]) => <a key={key} aria-current={key === active ? 'page' : undefined}
        href={key === 'all' ? '/staff/invoices' : `/staff/invoices?view=${key}`}>{label}</a>)}
    </nav>
    <section className="panel"><h2>{tabs.find(([key]) => key === active)?.[1]} <small>({invoices.length})</small></h2>
      <div className="table-wrap"><table className="table invoice-list"><thead><tr><th scope="col">Invoice number</th><th scope="col">Customer &amp; order</th><th scope="col">Due date</th><th scope="col" className="invoice-amount">Invoice total</th><th scope="col" className="invoice-amount">Amount paid</th><th scope="col" className="invoice-amount">Balance due</th><th scope="col">Payment status</th></tr></thead><tbody>
        {invoices.map(({invoice,billing}) => <tr key={invoice.number}><td><a href={`/staff/invoices/${invoice.number}/pdf`}><strong>{invoice.number}</strong></a><br /><small>Download PDF</small></td><td><a href={`/staff/bookings/${invoice.bookingId}`}>{invoice.customer.name || invoice.bookingId}</a><br /><small>{invoice.bookingId}</small></td><td>{invoice.due}</td><td className="invoice-amount">{money(invoice.total)}</td><td className="invoice-amount">{money(billing.paid)}</td><td className="invoice-amount"><strong>{money(billing.balance)}</strong></td><td><span className="invoice-status" data-status={billing.status}>{billing.status}</span></td></tr>)}
      </tbody></table></div>{!invoices.length && <p className="empty">No invoices in this view.</p>}
    </section></div>;
}
