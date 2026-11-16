'use client';

import { useActionState, useMemo, useState } from 'react';
import { useActionToast } from '../../../../components/ui/toast';
import { availability, dayStock, itemKey, packageAvailabilityDetails, sellableItems, type AppState } from '../../../../lib/domain/booking';
import { daySnapshot, staffDate, staffMonthTitle, stageHolds, toggleHold } from '../../../../lib/staff/desk';
import type { AvailabilityRequest } from '../../../../lib/infrastructure/store/types';
import { saveAvailabilityAction, type DeskFormState } from '../actions';
import type { customerStockReport } from '../../../../lib/operations/customer-stock';
import { OperationForm } from '../operation-form';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function AvailabilityDesk({
  version,
  todayIso,
  state,
  setup,
  turnaround,
  shortfalls,
  stockNames,
  bookings,
}: {
  version: number;
  todayIso: string;
  state: AppState;
  setup: number;
  turnaround: number;
  shortfalls?: ReturnType<typeof customerStockReport>;
  stockNames: Record<string, string>;
  bookings: { id: string; date: string; customer: string; packageName: string; status: string; time: string }[];
}) {
  const [seenVersion, setSeenVersion] = useState(version);
  const [changes, setChanges] = useState<AvailabilityRequest['changes']>([]);
  const [query, setQuery] = useState('');
  const opened = todayIso.split('-').map(Number) as [number, number, number];
  const [cursor, setCursor] = useState({ year: opened[0], month: opened[1] - 1 });
  const [selected, setSelected] = useState(todayIso);
  const [stateNote, submit, pending] = useActionState(saveAvailabilityAction, null satisfies DeskFormState);
  useActionToast(stateNote);
  if (version !== seenVersion) {
    setSeenVersion(version);
    setChanges([]);
  }
  const preview = stageHolds(state, changes);
  const bookingsByDate = useMemo(() => {
    const result = new Map<string, typeof bookings>();
    for (const booking of bookings) {
      const day = result.get(booking.date);
      if (day) day.push(booking);
      else result.set(booking.date, [booking]);
    }
    for (const day of result.values()) day.sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
    return result;
  }, [bookings]);
  const selectedBookings = bookingsByDate.get(selected) ?? [];
  const stock = dayStock(preview, selected);
  const missingStock = shortfalls?.days[selected] ?? shortfalls?.baseline;
  const itemShortfalls = new Map(Object.keys(missingStock ?? {}).filter(source => source.startsWith('item:')).map(source => [itemKey(source.slice(5)), source]));
  const dayStatus = availability(preview, selected);
  const past = selected < todayIso;
  const items = sellableItems(state).filter((item) => item.name.toLowerCase().includes(query.trim().toLowerCase()));
  const pendingDates = useMemo(() => new Set(changes.map((change) => change.date)), [changes]);
  const tracked = [...new Set([
    ...Object.keys(state.daily),
    ...state.blocks.map((block) => block.date),
    ...changes.map((change) => change.date),
  ])].sort();
  const first = new Date(Date.UTC(cursor.year, cursor.month, 1));
  const days = new Date(Date.UTC(cursor.year, cursor.month + 1, 0)).getUTCDate();
  const lead = first.getUTCDay();

  function choose(date: string) {
    setSelected(date);
    const [year, month] = date.split('-').map(Number) as [number, number];
    setCursor({ year, month: month - 1 });
  }

  function toggle(kind: 'day' | 'packages' | 'items', id: string) {
    if (past) return;
    setChanges((current) => toggleHold(current, daySnapshot(state, selected), selected, kind, id));
  }

  return (
    <>
    <header className="staff-page-title"><h1>Availability</h1>
      <nav className="inventory-jump" aria-label="Availability shortcuts">
        <a href="/staff/inventory">Update stock counts</a>
        <a href="/staff/inventory?section=issues">Update item condition</a>
        <a href="/staff/packages#stock-mappings">Change equipment used</a>
      </nav>
    </header>
    <div className="staff-calendar-layout staff-availability">
      <div className="availability-calendar">
        <section className="panel staff-calendar" aria-label="Booking calendar">
          <div className="calendar-head">
            <button type="button" aria-label="Previous month" onClick={() => setCursor(shiftMonth(cursor, -1))}>‹</button>
            <h2>{staffMonthTitle(cursor.year, cursor.month)}</h2>
            <button type="button" aria-label="Next month" onClick={() => setCursor(shiftMonth(cursor, 1))}>›</button>
          </div>
          <div className="calendar-grid">
            {WEEKDAYS.map((day) => <span className="day-name" key={day}>{day}</span>)}
            {Array.from({ length: lead }, (_, index) => <span key={`lead-${index}`} />)}
            {Array.from({ length: days }, (_, index) => {
              const date = iso(cursor.year, cursor.month, index + 1);
              const held = dayStock(preview, date);
              const count = bookingsByDate.get(date)?.length ?? 0;
              const noPackages = availability(preview, date) === 'Unavailable' && !held.closed && !held.activeBookings;
              const label = noPackages ? 'No packages' : dayLabel(held);
              return (
                <button
                  key={date}
                  type="button"
                  className="staff-day"
                  data-staff-day={date}
                  data-day-status={noPackages ? "limited" : dayTone(held)}
                  data-edited={pendingDates.has(date) || undefined}
                  aria-label={`${staffDate(date)} · ${label} · ${count} ${count === 1 ? 'booking' : 'bookings'}`}
                  aria-pressed={date === selected}
                  onClick={() => setSelected(date)}
                >
                  <b>{index + 1}</b>
                  {count > 0 && <small className="staff-day-count" aria-hidden="true">{count}</small>}
                </button>
              );
            })}
          </div>
          <p className="calendar-key"><span>Open</span><span>Limited or unavailable</span><span>Booked</span><span>Closed</span></p>
          <a className="staff-calendar-selected" href="#availability-selected-date">View {staffDate(selected)}</a>
        </section>
      </div>
      <div className="availability-controls">
        <section id="availability-selected-date" className="panel daily-panel staff-day-summary">
          <h2>{staffDate(selected)}</h2>
          <section className="calendar-day-bookings" aria-label="Bookings on selected date">
            <h3>Bookings ({selectedBookings.length})</h3>
            {selectedBookings.length ? <ul>{selectedBookings.map(booking => <li key={booking.id}>
              <a href={`/staff/bookings/${booking.id}`}>
                <strong>{booking.customer}</strong>
                <span>{booking.packageName}{booking.time ? ' · ' + booking.time : ''}</span>
                <small>{booking.status}</small>
              </a>
            </li>)}</ul> : <p>No bookings on this date.</p>}
          </section>
          <div className="daily-controls">
            <label className="field">
              Jump to date
              <input id="staff-date" type="date" value={selected} onChange={(event) => { if (event.target.value) choose(event.target.value); }} />
            </label>
            {tracked.length ? (
              <label className="field">
                Jump to an edited date
                <select id="staff-date-jump" value={tracked.includes(selected) ? selected : ''} onChange={(event) => { if (event.target.value) choose(event.target.value); }}>
                  <option value="">Choose a date</option>
                  {tracked.map((date) => <option key={date} value={date}>{staffDate(date)}</option>)}
                </select>
              </label>
            ) : null}
            <button className={`button small ${stock.closed ? 'light' : 'dark'}`} type="button" disabled={past} onClick={() => toggle('day', 'day')}>
              {stock.closed ? 'Reopen this date' : 'Close date'}
            </button>
          </div>
          <p className={`notice${stock.closed ? ' warn' : ''}`}>
            {past ? 'Past date.' : stock.closed ? 'Closed to new bookings.' : dayStatus === 'Available' ? 'Open for bookings.' : 'No packages available.'}
            {stock.activeBookings ? ` ${stock.activeBookings} active booking${stock.activeBookings === 1 ? '' : 's'} on this date.` : ''}
          </p>
          <p>{stock.packages.length} package blocks · {stock.items.length} item blocks</p>
          <form action={submit}>
            <input type="hidden" name="version" value={version} />
            <input type="hidden" name="changes" value={JSON.stringify(changes)} />
            <div className="daily-controls">
              <button className="button small dark" type="submit" disabled={pending || changes.length === 0}>
                Save availability{changes.length ? ` (${changes.length})` : ''}
              </button>
              {changes.length ? <button className="button small light" type="button" onClick={() => setChanges([])}>Discard</button> : null}
            </div>
          </form>
          {changes.length ? <p className="notice warn">Changes pending</p> : null}
        </section>
      </div>
      <div className="availability-packages">
        <section className="panel daily-panel">
          <h2>Package availability</h2>
          <p>Choose a date to see what customers can book. Open a package for details or to edit the stock it uses.</p>
          {state.packages.map((pkg) => {
            const blocked = stock.packages.includes(pkg.id);
            const details = packageAvailabilityDetails(pkg, preview, selected);
            return (
              <div key={pkg.id}>
              <div className="stock-row">
                <span>
                  <b>{pkg.name}</b>
                  <small>{past ? 'Past date' : details.available ? 'Available to book' : 'Unavailable to book'}</small>
                </span>
                <button
                  type="button"
                  className="availability-toggle"
                  disabled={past}
                  aria-pressed={blocked}
                  aria-label={`${blocked ? 'Allow' : 'Block'} ${pkg.name} on ${staffDate(selected)}`}
                  onClick={() => toggle('packages', pkg.id)}
                >
                  {blocked ? 'Remove date block' : 'Block for this date'}
                </button>
              </div>
              {!past && !details.available && <details className="ops-ledger">
                <summary>Why is it unavailable?</summary>
                {details.messages.map(message => <p key={message}>{message}</p>)}
                {details.sources.map(([source, reason]) => <div className="availability-reason" key={source}>
                  <b>{source.startsWith('package:') ? 'Package setup' : source.slice(5)}</b><small>{reason}</small>
                  {reason.startsWith('Not enough') && <>
                    {missingStock?.[source]?.map(part => <div className="availability-component" key={part.sku}>
                      <span>{stockNames[part.sku] ?? part.sku} · {part.available} available, {part.quantity} needed</span>
                      <a href={`/staff/inventory?sku=${encodeURIComponent(part.sku)}#stock-items`}>Edit count</a>
                      <a href={`/staff/inventory?section=issues&sku=${encodeURIComponent(part.sku)}#stock-issues`}>Edit condition</a>
                    </div>)}
                    <a href={`/staff/packages?mapping=${encodeURIComponent(source)}#stock-mappings`}>Change equipment used</a>
                  </>}
                </div>)}
              </details>}
              </div>
            );
          })}
        </section>
      </div>
      <div className="availability-items">
        <section className="panel daily-panel" id="reservation-buffers">
          <h2>Setup &amp; cleaning time</h2>
          <p>Equipment is held before delivery for setup and after return for cleaning. Changes apply to future reservations.</p>
          <OperationForm id={crypto.randomUUID()} operation="buffers" version={version} label="Save times">
            <div className="field-grid">
              <label className="field">Setup before delivery (minutes)<input name="setup" type="number" min={0} max={1440} required defaultValue={setup} /></label>
              <label className="field">Cleaning after return (minutes)<input name="turnaround" type="number" min={0} max={1440} required defaultValue={turnaround} /></label>
            </div>
          </OperationForm>
        </section>
        <section className="panel daily-panel">
          <h2>Items & add-ons</h2>
          <label className="field stock-search">
            Find an item
            <input id="staff-item-search" type="search" placeholder="e.g. Candy Pool" value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
          <div className="stock-list">
            {items.map((item) => {
              const blocked = stock.items.includes(item.id);
              const source = itemShortfalls.get(item.id);
              return (
                <div className="stock-row" key={item.id}>
                  <span>
                    <b>{item.name}</b>
                    <small>{itemNote(item.id, stock, Boolean(source))}</small>
                    {source && <a href={`/staff/packages?mapping=${encodeURIComponent(source)}#stock-mappings`}>View equipment used</a>}
                  </span>
                  <button
                    type="button"
                    className="availability-toggle"
                    disabled={past}
                    aria-pressed={blocked}
                    aria-label={`${blocked ? 'Allow' : 'Block'} ${item.name} on ${staffDate(selected)}`}
                    onClick={() => toggle('items', item.id)}
                  >
                    {blocked ? 'Remove date block' : 'Block for this date'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
    </>
  );
}

function itemNote(id: string, stock: ReturnType<typeof dayStock>, short: boolean): string {
  if (stock.reserved.includes(id)) return 'Reserved by a booking';
  if (stock.items.includes(id)) return 'Manually blocked';
  if (stock.closed) return 'Date closed';
  return short ? 'Not enough bookable stock' : 'Available';
}

function dayLabel(stock: ReturnType<typeof dayStock>): string {
  if (stock.closed) return 'Closed';
  if (stock.activeBookings) return `${stock.activeBookings} booked`;
  if (stock.items.length || stock.packages.length) return 'Limited';
  return 'Open';
}

function dayTone(stock: ReturnType<typeof dayStock>): 'closed' | 'booked' | 'limited' | 'open' {
  if (stock.closed) return 'closed';
  if (stock.activeBookings) return 'booked';
  if (stock.items.length || stock.packages.length) return 'limited';
  return 'open';
}

function shiftMonth(cursor: { year: number; month: number }, delta: number) {
  const next = new Date(Date.UTC(cursor.year, cursor.month + delta, 1));
  return { year: next.getUTCFullYear(), month: next.getUTCMonth() };
}

function iso(year: number, monthIndex: number, day: number): string {
  return new Date(Date.UTC(year, monthIndex, day)).toISOString().slice(0, 10);
}
