'use client';

import { useState } from 'react';
import { useActionState } from 'react';
import { BOOKING_STATUSES } from '../../../../lib/staff/desk';
import { saveBookingStatusAction, type DeskFormState } from '../actions';

export type BookingRow = {
  id: string;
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
  version,
  rows,
  requested,
  confirmed,
  blocks,
}: {
  version: number;
  rows: BookingRow[];
  requested: number;
  confirmed: number;
  blocks: number;
}) {
  const [filter, setFilter] = useState('all');
  const visible = rows.filter((row) => filter === 'all' || row.status === filter);
  return (
    <>
      <div className="metrics">
        <div className="panel"><strong>{requested}</strong><small>New requests</small></div>
        <div className="panel"><strong>{confirmed}</strong><small>Upcoming confirmed</small></div>
        <div className="panel"><strong>{blocks}</strong><small>Upcoming blocks</small></div>
      </div>
      <section className="panel staff-bookings">
        <div className="section-head">
          <h2>Booking requests</h2>
          <label className="field">
            Status filter
            <select id="booking-filter" className="filter" value={filter} onChange={(event) => setFilter(event.target.value)}>
              <option value="all">All statuses</option>
              {BOOKING_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
            </select>
          </label>
        </div>
        {visible.length === 0 ? <p className="empty">No booking requests match this filter.</p> : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Date & reference</th>
                  <th scope="col">Package</th>
                  <th scope="col">Customer</th>
                  <th scope="col">Quote</th>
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
                    <td>{row.quote}<br /><small>Demo payment</small></td>
                    <td><StatusForm key={`${row.id}:${row.status}:${version}`} id={row.id} status={row.status} version={version} /></td>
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

function StatusForm({ id, status, version }: { id: string; status: string; version: number }) {
  const [state, action, pending] = useActionState(saveBookingStatusAction, null satisfies DeskFormState);
  return (
    <form action={action}>
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="id" value={id} />
      <select className="filter" name="status" aria-label={`Status for ${id}`} defaultValue={status}>
        {BOOKING_STATUSES.map((item) => <option key={item}>{item}</option>)}
      </select>
      <button className="button small light" type="submit" disabled={pending}>Save</button>
      <FormNote state={state} />
    </form>
  );
}

function FormNote({ state }: { state: DeskFormState }) {
  if (!state) return null;
  return <p className={state.ok ? 'notice' : 'notice warn'} role={state.ok ? 'status' : 'alert'}>{state.message}</p>;
}
