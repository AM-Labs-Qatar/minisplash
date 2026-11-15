'use client';

import { useState } from 'react';
import { useActionState } from 'react';
import { availability, dayStock, sellableItems, type AppState } from '../../../../lib/domain/booking';
import { daySnapshot, staffDate, staffMonthTitle, stageHolds, toggleHold } from '../../../../lib/staff/desk';
import type { AvailabilityRequest } from '../../../../lib/infrastructure/store/types';
import { saveAvailabilityAction, type DeskFormState } from '../actions';
import { OperationForm } from '../operation-form';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function AvailabilityDesk({
  version,
  todayIso,
  state,
  setup,
  turnaround,
}: {
  version: number;
  todayIso: string;
  state: AppState;
  setup: number;
  turnaround: number;
}) {
  const [seenVersion, setSeenVersion] = useState(version);
  const [changes, setChanges] = useState<AvailabilityRequest['changes']>([]);
  const [query, setQuery] = useState('');
  const opened = todayIso.split('-').map(Number) as [number, number, number];
  const [cursor, setCursor] = useState({ year: opened[0], month: opened[1] - 1 });
  const [selected, setSelected] = useState(todayIso);
  const [stateNote, submit, pending] = useActionState(saveAvailabilityAction, null satisfies DeskFormState);
  if (version !== seenVersion) {
    setSeenVersion(version);
    setChanges([]);
  }
  const preview = stageHolds(state, changes);
  const stock = dayStock(preview, selected);
  const dayStatus = availability(preview, selected);
  const past = selected < todayIso;
  const items = sellableItems(state).filter((item) => item.name.toLowerCase().includes(query.trim().toLowerCase()));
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
    <div className="staff-calendar-layout staff-availability">
      <div className="availability-calendar">
        <section className="panel staff-calendar">
          <div className="calendar-head">
            <button type="button" aria-label="Previous staff month" onClick={() => setCursor(shiftMonth(cursor, -1))}>‹</button>
            <h2>{staffMonthTitle(cursor.year, cursor.month)}</h2>
            <button type="button" aria-label="Next staff month" onClick={() => setCursor(shiftMonth(cursor, 1))}>›</button>
          </div>
          <div className="calendar-grid">
            {WEEKDAYS.map((day) => <span className="day-name" key={day}>{day}</span>)}
            {Array.from({ length: lead }, (_, index) => <span key={`lead-${index}`} />)}
            {Array.from({ length: days }, (_, index) => {
              const date = iso(cursor.year, cursor.month, index + 1);
              const held = dayStock(preview, date);
              const label = dayLabel(held);
              return (
                <button
                  key={date}
                  type="button"
                  className="staff-day"
                  data-staff-day={date}
                  data-day-status={dayTone(held)}
                  aria-label={`${staffDate(date)} · ${label}`}
                  aria-pressed={date === selected}
                  onClick={() => setSelected(date)}
                >
                  <b>{index + 1}</b>
                  <small>{label}</small>
                </button>
              );
            })}
          </div>
          <p className="calendar-key"><span>Open</span><span>Limited</span><span>Booked</span><span>Closed</span></p>
        </section>
      </div>
      <div className="availability-controls">
        <section className="panel daily-panel staff-day-summary">
          <h2>{staffDate(selected)}</h2>
          <div className="daily-controls">
            <label className="field">
              Manage date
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
          <FormNote state={stateNote} />
        </section>
      </div>
      <div className="availability-packages">
        <section className="panel daily-panel">
          <h2>Packages</h2>
          {state.packages.map((pkg) => {
            const blocked = stock.packages.includes(pkg.id);
            return (
              <div className="stock-row" key={pkg.id}>
                <span>
                  <b>{pkg.name}</b>
                  <small>{blocked ? 'Manually blocked' : pkg.hidden ? 'Hidden from customers' : 'Listed'}</small>
                </span>
                <button
                  type="button"
                  className="availability-toggle"
                  disabled={past}
                  aria-pressed={blocked}
                  aria-label={`${blocked ? 'Allow' : 'Block'} ${pkg.name} on ${staffDate(selected)}`}
                  onClick={() => toggle('packages', pkg.id)}
                >
                  {blocked ? 'Blocked · allow' : 'Allowing · block'}
                </button>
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
              return (
                <div className="stock-row" key={item.id}>
                  <span>
                    <b>{item.name}</b>
                    <small>{itemNote(item.id, stock)}</small>
                  </span>
                  <button
                    type="button"
                    className="availability-toggle"
                    disabled={past}
                    aria-pressed={blocked}
                    aria-label={`${blocked ? 'Allow' : 'Block'} ${item.name} on ${staffDate(selected)}`}
                    onClick={() => toggle('items', item.id)}
                  >
                    {blocked ? 'Blocked · allow' : 'Allowing · block'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

function FormNote({ state }: { state: DeskFormState }) {
  if (!state) return null;
  return <p className={state.ok ? 'notice' : 'notice warn'} role={state.ok ? 'status' : 'alert'}>{state.message}</p>;
}

function itemNote(id: string, stock: ReturnType<typeof dayStock>): string {
  if (stock.reserved.includes(id)) return 'Reserved by a booking';
  if (stock.items.includes(id)) return 'Manually blocked';
  if (stock.closed) return 'Date closed';
  return 'Available';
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
