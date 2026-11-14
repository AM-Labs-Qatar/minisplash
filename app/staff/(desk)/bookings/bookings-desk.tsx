'use client';

import { useState } from 'react';
import { BOOKING_STATUSES } from '../../../../lib/staff/desk';

export type BookingRow = {
  id: string;
  date: string;
  amount: number;
  paymentStatus: string;
  balance: string;
  fulfillment: string;
  upcoming: boolean;
  when: string;
  packageLabel: string;
  packageName: string;
  status: string;
  name: string;
  tel: string;
  email: string;
  location: string;
  notes: string;
  policy: string;
  quote: string;
  chosen: string[];
  delivery: string;
  mapUrl: string;
};

export function BookingsDesk({
  view,
  rows,
  requested,
  confirmed,
  blocks,
}: {
  view?: string;
  rows: BookingRow[];
  requested: number;
  confirmed: number;
  blocks: number;
}) {
  const [payment,setPayment] = useState('all');
  const [fulfillment,setFulfillment] = useState(view ?? 'all');
  const [filter, setFilter] = useState('all');
  const [search,setSearch]=useState('');
  const [sort,setSort]=useState('date-asc');
  const [packageFilter,setPackageFilter]=useState('all');
  const [from,setFrom]=useState('');const [to,setTo]=useState('');
  const visible=rows.filter(row=>(payment==='all'||row.paymentStatus===payment)&&(fulfillment==='all'||(fulfillment==='deliveries'&&row.upcoming)||(fulfillment==='returns'&&['delivered','collected'].includes(row.fulfillment)))&&(filter==='all'||row.status===filter)&&(packageFilter==='all'||row.packageName===packageFilter)&&(!from||row.date>=from)&&(!to||row.date<=to)&&[row.id,row.name,row.tel,row.email,row.packageName].join(' ').toLowerCase().includes(search.trim().toLowerCase())).sort((a,b)=>{
    const order=sort==='date-desc'?b.date.localeCompare(a.date):sort==='name'?a.name.localeCompare(b.name):sort==='amount-desc'?b.amount-a.amount:a.date.localeCompare(b.date);
    return order||a.id.localeCompare(b.id);
  });
  return (
    <>
      <div className="staff-page-title"><h1>Bookings</h1><p>Find a booking, review party details and update its status.</p></div>
      <div className="metrics">
        <div className="panel"><strong>{requested}</strong><small>New requests</small></div>
        <div className="panel"><strong>{confirmed}</strong><small>Upcoming confirmed</small></div>
        <div className="panel"><strong>{blocks}</strong><small>Upcoming blocks</small></div>
      </div>
      <section className="panel staff-bookings">
        <div className="section-head">
          <h2>All bookings <small>({visible.length})</small></h2>
          <label className="field">
            Status filter
            <select id="booking-filter" className="filter" value={filter} onChange={(event) => setFilter(event.target.value)}>
              <option value="all">All statuses</option>
              {BOOKING_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
            </select>
          </label>
        </div>
        <div className="booking-toolbar">
          <label className="field">Search<input type="search" placeholder="Name, phone or booking reference" value={search} onChange={e=>setSearch(e.target.value)}/></label>
          <label className="field">Package<select value={packageFilter} onChange={e=>setPackageFilter(e.target.value)}><option value="all">All packages</option>{Array.from(new Set(rows.map(row=>row.packageName))).map(name=><option key={name}>{name}</option>)}</select></label>
          <label className="field">Sort by<select value={sort} onChange={e=>setSort(e.target.value)}><option value="date-asc">Party date: earliest first</option><option value="date-desc">Party date: latest first</option><option value="name">Customer: A–Z</option><option value="amount-desc">Total: highest first</option></select></label>
          <label className="field">Payment status<select value={payment} onChange={e=>setPayment(e.target.value)}><option value="all">All payments</option>{['Uninvoiced','Unpaid','Part paid','Overdue','Settled','Refund due','Void'].map(status=><option key={status}>{status}</option>)}</select></label>
          <label className="field">Fulfillment<select value={fulfillment} onChange={e=>setFulfillment(e.target.value)}><option value="all">All bookings</option><option value="deliveries">Upcoming deliveries</option><option value="returns">Awaiting return</option></select></label>
          <label className="field">From<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label className="field">To<input type="date" min={from} value={to} onChange={e=>setTo(e.target.value)}/></label>
          <button type="button" className="button small light" onClick={()=>{setSearch('');setFilter('all');setPackageFilter('all');setFrom('');setTo('');setSort('date-asc');setPayment('all');setFulfillment('all')}}>Reset filters</button>
        </div>
        {visible.length === 0 ? <p className="empty">No booking requests match this filter.</p> : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Date & reference</th>
                  <th scope="col">Package</th>
                  <th scope="col">Customer</th>
                  <th scope="col">Total / balance due</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr key={row.id} data-booking-id={row.id}>
                    <td><b>{row.when}</b><br /><small>{row.id}</small></td>
                    <td>
                      <span className="package-label">{row.packageLabel}</span><br /><b>{row.packageName}</b>
                      <details>
                        <summary>Selections & notes</summary>
                        <div>
                          {row.chosen.map((item) => <p key={item}>{item}</p>)}
                          {row.location ? <p>Address · {row.location}</p> : null}
                          {row.policy?<p>{row.policy}</p>:null}
                          {row.notes ? <p>{row.notes}</p> : null}
                        </div>
                      </details>
                    </td>
                    <td>
                      <b>{row.name}</b><br />{row.tel}
                      {row.email ? <><br /><small>{row.email}</small></> : null}
                      {row.delivery ? <><br /><b>{row.delivery}</b></> : null}
                      {row.mapUrl ? <><br /><a className="staff-pin" href={row.mapUrl} target="_blank" rel="noopener noreferrer"><svg className="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/></svg>Open map pin</a></> : null}
                    </td>
                    <td>{row.quote}<br /><small>{row.balance} · {row.paymentStatus}</small></td>
                    <td><b>{row.status}</b><br /><small className="ops-phase">{row.fulfillment}</small><br /><a href={`/staff/bookings/${row.id}`}>Manage booking</a></td>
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
