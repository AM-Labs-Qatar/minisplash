'use client';

import { useState } from 'react';
import { BOOKING_STATUSES } from '../../../../lib/domain/booking';

import { bookingFilters, bookingQuery, visibleBookings, type BookingFilters, type BookingRow } from './booking-list';

export function BookingsDesk({
  initialFilters,
  rows,
  requested,
  confirmed,
  blocks,
}: {
  initialFilters: BookingFilters;
  rows: BookingRow[];
  requested: number;
  confirmed: number;
  blocks: number;
}) {
  const [filters, setFilters] = useState(initialFilters);
  const { payment, view: fulfillment, status: filter, q: search, sort, package: packageFilter, from, to } = filters;
  const query = bookingQuery(filters);
  const visible = visibleBookings(rows, filters);
  const packages = Array.from(new Set(rows.map((row) => row.packageName))).filter(Boolean);

  function update(changes: Partial<BookingFilters>) {
    const next = { ...filters, ...changes };
    setFilters(next);
    window.history.replaceState(null, '', '/staff/bookings' + bookingQuery(next));
  }

  return (
    <>
      <div className="staff-page-title bookings-head">
        <div>
          <h1>Bookings</h1>
          <p>{visible.length} shown · {requested} new · {confirmed} confirmed · {blocks} blocks</p>
        </div>
      </div>

      <section className="panel staff-bookings">
        <div className="booking-toolbar compact-filters">
          <label className="field search-field">
            <span className="visually-hidden">Search</span>
            <input
              type="search"
              placeholder="Search name, phone, or reference"
              value={search}
              onChange={(e) => update({ q: e.target.value })}
            />
          </label>
          <label className="field">
            <span className="visually-hidden">Status</span>
            <select value={filter} onChange={(e) => update({ status: e.target.value })} aria-label="Status">
              <option value="all">All statuses</option>
              {BOOKING_STATUSES.map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="visually-hidden">Package</span>
            <select value={packageFilter} onChange={(e) => update({ package: e.target.value })} aria-label="Package">
              <option value="all">All packages</option>
              {packages.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="visually-hidden">Payment</span>
            <select value={payment} onChange={(e) => update({ payment: e.target.value })} aria-label="Payment">
              <option value="all">All payments</option>
              {['Uninvoiced', 'Full payment simulated', 'Unpaid', 'Part paid', 'Overdue', 'Settled', 'Refund due', 'Void'].map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="visually-hidden">Fulfillment</span>
            <select value={fulfillment} onChange={(e) => update({ view: e.target.value })} aria-label="Fulfillment">
              <option value="all">All bookings</option>
              <option value="deliveries">Upcoming deliveries</option>
              <option value="returns">Awaiting return</option>
            </select>
          </label>
          <label className="field">
            <span className="visually-hidden">Sort</span>
            <select value={sort} onChange={(e) => update({ sort: e.target.value })} aria-label="Sort">
              <option value="date-asc">Date ↑</option>
              <option value="date-desc">Date ↓</option>
              <option value="name">Name A–Z</option>
              <option value="amount-desc">Total ↓</option>
            </select>
          </label>
          <label className="field date-field">
            <span className="visually-hidden">From</span>
            <input type="date" value={from} onChange={(e) => update({ from: e.target.value })} aria-label="From date" />
          </label>
          <label className="field date-field">
            <span className="visually-hidden">To</span>
            <input type="date" min={from} value={to} onChange={(e) => update({ to: e.target.value })} aria-label="To date" />
          </label>
          <button type="button" className="text-reset" onClick={() => update(bookingFilters({}))}>
            Reset
          </button>
        </div>

        {visible.length === 0 ? (
          <p className="empty">No booking requests match this filter.</p>
        ) : (
          <div className="table-wrap">
            <table className="table bookings-table">
              <thead>
                <tr>
                  <th scope="col">Party</th>
                  <th scope="col">Package</th>
                  <th scope="col">Customer</th>
                  <th scope="col" className="num">Total</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="visually-hidden">Open</span></th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr key={row.id} data-booking-id={row.id}>
                    <td>
                      <a className="cell-main" href={`/staff/bookings/${row.id}${query}`}>
                        {row.when}
                        <span className="cell-sub">{row.id}</span>
                      </a>
                    </td>
                    <td>
                      <span className="cell-main">
                        {row.packageName}
                        <span className="cell-sub">{row.packageLabel}</span>
                      </span>
                    </td>
                    <td>
                      <span className="cell-main">
                        {row.name || '—'}
                        <span className="cell-sub">{row.tel || 'No phone'}</span>
                      </span>
                    </td>
                    <td className="num">
                      <span className="cell-main">
                        {row.quote}
                        <span className="cell-sub">
                          {row.paymentStatus}
                          {row.balance !== '—' ? ` · ${row.balance}` : ''}
                        </span>
                      </span>
                    </td>
                    <td>
                      <span className="cell-main">
                        {row.status}
                        <span className="cell-sub ops-phase">{row.fulfillment}</span>
                      </span>
                    </td>
                    <td className="row-action">
                      <a href={`/staff/bookings/${row.id}${query}`}>Open</a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
