'use client';

import { useState } from 'react';
import { Icon } from '../../../../components/ui/icons';
import { BOOKING_STATUSES } from '../../../../lib/domain/booking';

import { bookingFilters, bookingQuery, visibleBookings, type BookingFilters, type BookingRow } from './booking-list';
import { useListPosition } from '../list-position';
import { StatusChip } from './status-chip';

function labelPhase(phase: string): string {
  return phase.charAt(0).toUpperCase() + phase.slice(1);
}

export function BookingsDesk({
  management = true,
  initialFilters,
  rows,
  requested,
  confirmed,
  blocks,
}: {
  management?: boolean;
  initialFilters: BookingFilters;
  rows: BookingRow[];
  requested: number;
  confirmed: number;
  blocks: number;
}) {
  const [filters, setFilters] = useState(initialFilters);
  const { payment, view: fulfillment, status: filter, q: search, sort, package: packageFilter, from, to } = filters;
  const query = bookingQuery(filters);
  const invalidRange = Boolean(from && to && from > to);
  const visible = visibleBookings(rows, filters);
  const packages = Array.from(new Set(rows.map((row) => row.packageName))).filter(Boolean);
  const defaults = bookingFilters({});
  const activeFilterCount = (
    [
      filter !== defaults.status,
      packageFilter !== defaults.package,
      payment !== defaults.payment,
      fulfillment !== defaults.view,
      sort !== defaults.sort,
      Boolean(from),
      Boolean(to),
    ] as boolean[]
  ).filter(Boolean).length;

  function update(changes: Partial<BookingFilters>) {
    const next = { ...filters, ...changes };
    setFilters(next);
    window.history.replaceState(null, '', '/staff/bookings' + bookingQuery(next));
  }

  const rememberPosition = useListPosition('bookings');

  return (
    <>
      <div className="staff-page-title bookings-head">
        <div>
          <h1>Bookings</h1>
          <p>
            {visible.length} of {rows.length} · {requested} new · {confirmed} upcoming{management && blocks > 0 ? ' · ' + blocks + ' blocks' : ''}
          </p>
        </div>
      </div>

      <section onClickCapture={rememberPosition} className="panel staff-bookings">
        <div className="booking-toolbar compact-filters">
          <label className="field search-field">
            <span>Search</span>
            <input
              type="search"
              placeholder="Name, phone, ID…"
              value={search}
              onChange={(e) => update({ q: e.target.value })}
            />
          </label>
          <details className="booking-filters-more">
            <summary data-active={activeFilterCount > 0}>
              Filters{activeFilterCount > 0 ? ` · ${activeFilterCount}` : ''}
            </summary>
            <div className="booking-filters-grid">
              <label className="field">
                <span>Status</span>
                <select value={filter} onChange={(e) => update({ status: e.target.value })}>
                  <option value="all">All statuses</option>
                  {BOOKING_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Package</span>
                <select value={packageFilter} onChange={(e) => update({ package: e.target.value })}>
                  <option value="all">All packages</option>
                  {packages.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Payment</span>
                <select value={payment} onChange={(e) => update({ payment: e.target.value })}>
                  <option value="all">All payments</option>
                  {['Uninvoiced', 'Full payment simulated', 'Unpaid', 'Part paid', 'Overdue', 'Settled', 'Refund due', 'Void'].map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Fulfillment</span>
                <select value={fulfillment} onChange={(e) => update({ view: e.target.value })}>
                  <option value="all">All bookings</option>
                  <option value="deliveries">Upcoming deliveries</option>
                  <option value="returns">Awaiting return</option>
                </select>
              </label>
              <label className="field">
                <span>Sort</span>
                <select value={sort} onChange={(e) => update({ sort: e.target.value })}>
                  <option value="date-asc">Event date ↑</option>
                  <option value="date-desc">Event date ↓</option>
                  <option value="name">Name A–Z</option>
                  <option value="amount-desc">Total ↓</option>
                </select>
              </label>
              <div className="booking-date-filters">
                <label className="field date-field">
                  <span>From</span>
                  <input type="date" value={from} onChange={(e) => update({ from: e.target.value })} />
                </label>
                <label className="field date-field">
                  <span>To</span>
                  <input type="date" min={from} aria-invalid={invalidRange} value={to} onChange={(e) => update({ to: e.target.value })} />
                </label>
                <button type="button" className="text-reset" onClick={() => update(bookingFilters({}))}>
                  Reset
                </button>
              </div>
              {invalidRange && <p role="alert" className="field-error">Choose an end date on or after the start date.</p>}
            </div>
          </details>
        </div>

        {visible.length === 0 ? (
          <div className="empty" role="status">
            {rows.length ? <>
              <p>{invalidRange ? 'Check the date range in Filters.' : 'No bookings match. Try another name, phone number or date.'}</p>
              <button className="button light small" type="button" onClick={() => update(defaults)}>Clear search and filters</button>
            </> : <p>{management ? 'New booking requests will appear here.' : 'No assignments yet. Check your schedule or contact your manager.'}</p>}
          </div>
        ) : (
          <>
          <div className="table-wrap booking-table-desktop">
            <table className="table bookings-table">
              <thead>
                <tr>
                  <th scope="col">Submitted</th>
                  <th scope="col">Event date</th>
                  <th scope="col">Booking</th>
                  <th scope="col">Customer</th>
                  <th scope="col">Package</th>
                  <th scope="col" className="num">
                    Total
                  </th>
                  <th scope="col">Payment</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr key={row.id} data-booking-id={row.id}>
                    <td>
                      <a className="cell-stack" href={`/staff/bookings/${row.id}${query}`}>
                        <span className="cell-primary">{row.submittedLabel}</span>
                      </a>
                    </td>
                    <td>
                      <a className="cell-stack" href={`/staff/bookings/${row.id}${query}`}>
                        <span className="cell-primary">{row.dateLabel}</span>
                        {row.timeLabel ? <span className="cell-secondary">{row.timeLabel}</span> : null}
                      </a>
                    </td>
                    <td>
                      <a className="cell-ref" href={`/staff/bookings/${row.id}${query}`}>
                        {row.id}
                      </a>
                    </td>
                    <td>
                      <span className="cell-stack">
                        <span className="cell-primary">{row.name || '-'}</span>
                        {row.tel ? (
                          <a className="cell-secondary cell-link" href={`tel:${row.tel.replace(/\s+/g, '')}`}>
                            {row.tel}
                          </a>
                        ) : (
                          <span className="cell-secondary">No phone</span>
                        )}
                      </span>
                    </td>
                    <td>
                      <span className="cell-primary">{row.packageName || row.packageLabel}</span>
                    </td>
                    <td className="num">
                      <span className="cell-primary">{row.quote}</span>
                    </td>
                    <td>
                      <span className="cell-stack">
                        <StatusChip kind="payment" value={row.paymentStatus} />
                        {row.balance ? <span className="cell-secondary">Due {row.balance}</span> : null}
                      </span>
                    </td>
                    <td>
                      <span className="cell-stack">
                        <StatusChip kind="booking" value={row.status} />
                        {row.status !== 'Cancelled' && row.fulfillment !== 'Unscheduled' ? (
                          <span className="cell-secondary">{labelPhase(row.fulfillment)}</span>
                        ) : null}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="booking-mobile-list" aria-label="Bookings">
            {visible.map(row => (
              <li key={row.id}>
                <div className="booking-mobile-head">
                  <a href={`/staff/bookings/${row.id}${query}`}><strong>{row.name || 'Open booking'}</strong><Icon name="next" /></a>
                  <StatusChip kind="booking" value={row.status} />
                </div>
                <dl className="booking-mobile-facts">
                  <div><dt>Event date</dt><dd>{row.dateLabel}{row.timeLabel && <small>{row.timeLabel}</small>}</dd></div>
                  <div><dt>Submitted</dt><dd>{row.submittedLabel}</dd></div>
                  <div><dt>Booking ID</dt><dd><a href={`/staff/bookings/${row.id}${query}`}>{row.id}</a></dd></div>
                  <div><dt>Package</dt><dd>{row.packageName || row.packageLabel}</dd></div>
                  <div><dt>Total</dt><dd>{row.quote}</dd></div>
                  <div><dt>Payment</dt><dd><StatusChip kind="payment" value={row.paymentStatus} />
                    {row.balance && <small>Due {row.balance}</small>}</dd></div>
                  {row.status !== 'Cancelled' && row.fulfillment !== 'Unscheduled' && <div><dt>Fulfillment</dt><dd>{labelPhase(row.fulfillment)}</dd></div>}
                  {row.tel && <div><dt>Phone</dt><dd><a href={`tel:${row.tel.replace(/\s+/g, '')}`}>{row.tel}</a></dd></div>}
                </dl>
              </li>
            ))}
          </ul>
          </>
        )}
      </section>
    </>
  );
}
