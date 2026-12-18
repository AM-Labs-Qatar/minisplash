'use client';

import { useMemo, useState } from 'react';
import { useListPosition } from '../list-position';
import { StatusChip } from '../bookings/status-chip';

export type InvoiceDeskRow = {
  number: string;
  bookingId: string;
  customerName: string;
  customerTel: string;
  customerEmail: string;
  due: string;
  dueLabel: string;
  totalLabel: string;
  paidLabel: string;
  balanceLabel: string;
  status: string;
  balance: number;
  overdue: boolean;
};

const views = [
  { id: 'all', label: 'All' },
  { id: 'unpaid', label: 'Outstanding' },
  { id: 'overdue', label: 'Overdue' },
] as const;

type ViewId = (typeof views)[number]['id'];

function viewHref(view: ViewId, q: string) {
  const params = new URLSearchParams();
  if (view !== 'all') params.set('view', view);
  if (q.trim()) params.set('q', q.trim());
  const query = params.toString();
  return '/staff/invoices' + (query ? `?${query}` : '');
}

function invoiceDetailHref(number: string, view: ViewId, search: string) {
  return viewHref(view, search).replace('/staff/invoices', '/staff/invoices/' + encodeURIComponent(number));
}

export function InvoicesDesk({
  rows,
  initialView,
  initialQuery,
}: {
  rows: InvoiceDeskRow[];
  initialView: ViewId;
  initialQuery: string;
}) {
  const [view, setView] = useState<ViewId>(initialView);
  const [search, setSearch] = useState(initialQuery);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (view === 'overdue' && !row.overdue) return false;
      if (view === 'unpaid' && row.balance <= 0) return false;
      if (!needle) return true;
      return [row.number, row.bookingId, row.customerName, row.customerTel, row.customerEmail, row.status]
        .join(' ')
        .toLowerCase()
        .includes(needle);
    });
  }, [rows, search, view]);

  function syncUrl(nextView: ViewId, nextQuery: string) {
    window.history.replaceState(null, '', viewHref(nextView, nextQuery));
  }

  const rememberPosition = useListPosition('invoices');

  return (
    <>
      <div className="staff-page-title bookings-head">
        <div>
          <h1>Invoices</h1>
          <p>{visible.length} shown</p>
        </div>
        <a className="button small light" href="/staff/invoices/export" download>Export orders &amp; invoices</a>
      </div>

      <section onClickCapture={rememberPosition} className="panel staff-bookings staff-invoices">
        <nav className="desk-tabs" aria-label="Invoice views">
          {views.map((tab) => (
            <a
              key={tab.id}
              className="desk-tab"
              href={viewHref(tab.id, search)}
              aria-current={view === tab.id ? 'page' : undefined}
              onClick={(event) => {
                event.preventDefault();
                setView(tab.id);
                syncUrl(tab.id, search);
              }}
            >
              {tab.label}
            </a>
          ))}
        </nav>

        <div className="booking-toolbar compact-filters invoice-filters">
          <label className="field search-field">
            <span>Search</span>
            <input
              type="search"
              placeholder="Name, phone, booking ID, invoice…"
              value={search}
              onChange={(event) => {
                const next = event.target.value;
                setSearch(next);
                syncUrl(view, next);
              }}
            />
          </label>
        </div>

        {visible.length === 0 ? (
          <div className="empty" role="status">
            {!rows.length ? <p>Invoices will appear here when issued from a booking.</p> : <>
              <p>{search ? 'No matching invoices. Try a booking ID or customer name.' : view === 'overdue' ? 'No overdue invoices.' : 'All invoices are settled.'}</p>
              <a className="button small light" href="/staff/invoices">Show all invoices</a>
            </>}
          </div>
        ) : (
          <>
            <div className="table-wrap invoice-table-desktop">
              <table className="table bookings-table invoices-table">
                <thead>
                  <tr>
                    <th scope="col">Booking</th>
                    <th scope="col">Customer</th>
                    <th scope="col">Due</th>
                    <th scope="col" className="num">Invoiced</th>
                    <th scope="col" className="num">Paid</th>
                    <th scope="col" className="num">Balance</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row) => (
                    <tr key={row.number}>
                      <td>
                        <div className="cell-stack">
                          <a className="cell-ref" href={`/staff/bookings/${row.bookingId}`}>
                            {row.bookingId}
                          </a>
                          <a className="cell-secondary" href={invoiceDetailHref(row.number, view, search)}>
                            {row.number}
                          </a>
                        </div>
                      </td>
                      <td>
                        <a className="cell-primary" href={`/staff/bookings/${row.bookingId}`}>
                          {row.customerName || '—'}
                        </a>
                      </td>
                      <td>
                        <time dateTime={row.due}>{row.dueLabel}</time>
                      </td>
                      <td className="num">{row.totalLabel}</td>
                      <td className="num">{row.paidLabel}</td>
                      <td className="num">
                        <strong>{row.balanceLabel}</strong>
                      </td>
                      <td>
                        <StatusChip kind="payment" value={row.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="invoice-mobile-list" aria-label="Invoices">
              {visible.map((row) => (
                <li key={row.number}>
                  <div className="booking-mobile-head">
                    <a href={`/staff/bookings/${row.bookingId}`}><strong>{row.bookingId}</strong></a>
                    <StatusChip kind="payment" value={row.status} />
                  </div>
                  <dl className="booking-mobile-facts">
                    <div><dt>Customer</dt><dd>{row.customerName || '—'}</dd></div>
                    <div><dt>Invoice</dt><dd><a href={invoiceDetailHref(row.number, view, search)}>{row.number}</a></dd></div>
                    <div><dt>Due date</dt><dd><time dateTime={row.due}>{row.dueLabel}</time></dd></div>
                    <div><dt>Total</dt><dd>{row.totalLabel}</dd></div>
                    <div><dt>Paid</dt><dd>{row.paidLabel}</dd></div>
                    <div><dt>Balance</dt><dd><strong>{row.balanceLabel}</strong></dd></div>
                  </dl>
                  <a className="button small light invoice-card-pdf" href={invoiceDetailHref(row.number, view, search)}>View invoice</a>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  );
}
