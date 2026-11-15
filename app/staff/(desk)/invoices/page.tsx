import { today } from '../../../../lib/domain/booking';
import { invoiceBalance, money } from '../../../../lib/operations/model';
import { staffDate } from '../../../../lib/staff/desk';
import { loadStaffDesk } from '../actions';
import { StatusChip } from '../bookings/status-chip';

export const metadata = { title: 'Invoices · Staff desk' };

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { state } = await loadStaffDesk();
  const { view } = await searchParams;
  const now = today();
  const invoices = (state.operations?.invoices ?? [])
    .slice()
    .reverse()
    .map((invoice) => ({ invoice, billing: invoiceBalance(invoice, now) }))
    .filter((row) =>
      view === 'overdue' ? row.billing.overdue : view === 'unpaid' ? row.billing.balance > 0 : true,
    );

  const tabs = [
    { href: '/staff/invoices', label: 'All', active: !view },
    { href: '/staff/invoices?view=unpaid', label: 'Outstanding', active: view === 'unpaid' },
    { href: '/staff/invoices?view=overdue', label: 'Overdue', active: view === 'overdue' },
  ] as const;

  return (
    <div className="operations-desk">
      <div className="staff-page-title bookings-head">
        <div>
          <h1>Invoices</h1>
          <p>{invoices.length} shown</p>
        </div>
        <a className="button small light" href="/staff/invoices/export" download>Export orders &amp; invoices</a>
      </div>

      <section className="panel staff-bookings staff-invoices">
        <nav className="desk-tabs" aria-label="Invoice views">
          {tabs.map((tab) => (
            <a
              key={tab.href}
              className="desk-tab"
              href={tab.href}
              aria-current={tab.active ? 'page' : undefined}
            >
              {tab.label}
            </a>
          ))}
        </nav>

        <div className="table-wrap">
          <table className="table bookings-table invoices-table">
            <thead>
              <tr>
                <th scope="col">Invoice</th>
                <th scope="col">Customer</th>
                <th scope="col">Due</th>
                <th scope="col" className="num">Invoiced</th>
                <th scope="col" className="num">Paid</th>
                <th scope="col" className="num">Balance</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map(({ invoice, billing }) => (
                <tr key={invoice.number}>
                  <td>
                    <div className="cell-stack">
                      <a className="cell-ref" href={`/staff/bookings/${invoice.bookingId}`}>
                        {invoice.number}
                      </a>
                      <a className="cell-secondary" href={`/staff/invoices/${invoice.number}/pdf`}>
                        Download PDF
                      </a>
                    </div>
                  </td>
                  <td>
                    <a className="cell-stack" href={`/staff/bookings/${invoice.bookingId}`}>
                      <span className="cell-primary">{invoice.customer.name || invoice.bookingId}</span>
                      <span className="cell-secondary">{invoice.bookingId}</span>
                    </a>
                  </td>
                  <td>
                    <time dateTime={invoice.due}>{staffDate(invoice.due)}</time>
                  </td>
                  <td className="num">{money(invoice.total)}</td>
                  <td className="num">{money(billing.paid)}</td>
                  <td className="num">
                    <strong>{money(billing.balance)}</strong>
                  </td>
                  <td>
                    <StatusChip kind="payment" value={billing.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!invoices.length ? <p className="empty">No invoices in this view.</p> : null}
      </section>
    </div>
  );
}
