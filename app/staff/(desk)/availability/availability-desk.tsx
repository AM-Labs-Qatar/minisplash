'use client';

import { useActionState, useEffect, useMemo, useState } from 'react';
import { useActionToast } from '../../../../components/ui/toast';
import { parseIsoDate, availability, dayStock, itemKey, packageAvailabilityDetails, sellableItems, type AppState } from '../../../../lib/domain/booking';
import { daySnapshot, staffDate, staffMonthTitle, stageHolds, toggleHold } from '../../../../lib/staff/desk';
import type { AvailabilityRequest } from '../../../../lib/infrastructure/store/types';
import { saveAvailabilityAction, type DeskFormState } from '../actions';
import type { customerStockReport } from '../../../../lib/operations/customer-stock';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const TABS = [
  { id: 'overview', hash: 'availability-overview', label: 'Overview' },
  { id: 'packages', hash: 'availability-packages', label: 'Packages' },
  { id: 'items', hash: 'availability-items', label: 'Items' },
] as const;

type TabId = (typeof TABS)[number]['id'];

function tabFromHash(hash: string): TabId {
  const clean = hash.replace(/^#/, '');
  if (clean === 'availability-day' || clean === 'day') return 'overview';
  const match = TABS.find((tab) => tab.hash === clean || tab.id === clean);
  return match?.id ?? 'overview';
}

export function AvailabilityDesk({
  version,
  todayIso,
  state,
  shortfalls,
  stockNames,
  bookings,
}: {
  version: number;
  todayIso: string;
  state: AppState;
  shortfalls?: ReturnType<typeof customerStockReport>;
  stockNames: Record<string, string>;
  bookings: { id: string; date: string; customer: string; packageName: string; status: string; time: string }[];
}) {
  const [seenVersion, setSeenVersion] = useState(version);
  const [changes, setChanges] = useState<AvailabilityRequest['changes']>([]);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<TabId>('overview');
  const [calendarOpen, setCalendarOpen] = useState(true);
  const opened = todayIso.split('-').map(Number) as [number, number, number];
  const [cursor, setCursor] = useState({ year: opened[0], month: opened[1] - 1 });
  const [selected, setSelected] = useState(todayIso);
  const [stateNote, submit, pending] = useActionState(saveAvailabilityAction, null satisfies DeskFormState);
  useActionToast(stateNote);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const day = params.get('day');
    if (day && parseIsoDate(day)) {
      setSelected(day);
      setCursor({ year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)) - 1 });
    }
    setQuery(params.get('find') ?? '');
    const apply = () => setTab(tabFromHash(window.location.hash));
    apply();
    window.addEventListener('hashchange', apply);
    return () => window.removeEventListener('hashchange', apply);
  }, []);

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
  const first = new Date(Date.UTC(cursor.year, cursor.month, 1));
  const days = new Date(Date.UTC(cursor.year, cursor.month + 1, 0)).getUTCDate();
  const lead = first.getUTCDay();

  function remember(key: string, value: string) {
    const url = new URL(location.href);
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
    history.replaceState(null, '', url);
  }

  function selectTab(id: TabId) {
    const meta = TABS.find((row) => row.id === id)!;
    setTab(id);
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#${meta.hash}`);
  }

  function toggle(kind: 'day' | 'packages' | 'items', id: string) {
    if (past) return;
    setChanges((current) => toggleHold(current, daySnapshot(state, selected), selected, kind, id));
  }

  const dayToneLabel = past
    ? 'Past'
    : stock.closed
      ? 'Closed'
      : dayStatus === 'Available'
        ? 'Open'
        : 'Limited';
  const dayNotice = past
    ? 'Past date — edits are locked.'
    : stock.closed
      ? 'Closed day — shut to new bookings.'
      : dayStatus === 'Available'
        ? 'Open for bookings.'
        : 'Limited — no packages available.';

  return (
    <>
      <header className="staff-page-title bookings-head">
        <div>
          <h1>Availability</h1>
          <p>Pick a date, then close the day or block packages and items from booking.</p>
        </div>
      </header>

      <div
        className="staff-calendar-layout staff-availability availability-shell"
        data-calendar-open={calendarOpen ? 'true' : 'false'}
      >
        <div className="availability-calendar">
          <section className="panel staff-calendar" aria-label="Booking calendar">
            <div className="availability-calendar-toolbar">
              <button
                type="button"
                className="availability-calendar-toggle"
                aria-expanded={calendarOpen}
                aria-controls="availability-calendar-body"
                onClick={() => setCalendarOpen((open) => !open)}
              >
                <span>{calendarOpen ? 'Hide calendar' : 'Show calendar'}</span>
                <span aria-hidden="true">{calendarOpen ? '▴' : '▾'}</span>
              </button>
            </div>
            {calendarOpen ? (
              <div id="availability-calendar-body">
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
                    const pastDay = date < todayIso;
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
                        data-past={pastDay || undefined}
                        aria-current={date === todayIso ? 'date' : undefined}
                        data-day-status={noPackages ? 'limited' : dayTone(held)}
                        data-edited={pendingDates.has(date) || undefined}
                        aria-label={`${staffDate(date)}${pastDay ? ' · Past date' : ''} · ${label} · ${count} ${count === 1 ? 'booking' : 'bookings'}`}
                        aria-pressed={date === selected}
                        onClick={() => { setSelected(date); remember('day', date); }}
                      >
                        <b>{index + 1}</b>
                        {count > 0 && <small className="staff-day-count" aria-hidden="true">{count}</small>}
                      </button>
                    );
                  })}
                </div>
                <p className="calendar-key"><span>Open</span><span>Limited or unavailable</span><span>Booked</span><span>Closed</span></p>
              </div>
            ) : null}
            <div className="availability-selected" aria-live="polite">
              <div className="availability-selected-head">
                <small>Selected date</small>
                <div className="availability-selected-title">
                  <strong>{staffDate(selected)}</strong>
                  <span className="availability-status" data-tone={past ? 'past' : dayTone(stock)}>{dayToneLabel}</span>
                </div>
                <p className="availability-selected-note">{dayNotice}</p>
              </div>
              <dl className="availability-selected-facts">
                <div>
                  <dt>Packages blocked</dt>
                  <dd>{stock.packages.length}</dd>
                </div>
                <div>
                  <dt>Items blocked</dt>
                  <dd>{stock.items.length}</dd>
                </div>
                <div>
                  <dt>Bookings</dt>
                  <dd>{stock.activeBookings}</dd>
                </div>
              </dl>
            </div>
          </section>
          <form className="availability-save" action={submit}>
            <input type="hidden" name="version" value={version} />
            <input type="hidden" name="changes" value={JSON.stringify(changes)} />
            {!changes.length && <small id="availability-help">Block or allow a date, package or item to enable saving.</small>}
            <button aria-describedby={!changes.length ? 'availability-help' : undefined} className="button small dark" type="submit" disabled={pending || changes.length === 0}>
              Save availability{changes.length ? ` (${changes.length})` : ''}
            </button>
            {changes.length ? <button className="button small light" type="button" onClick={() => { if (window.confirm("Discard all unsaved availability changes?")) setChanges([]); }}>Discard</button> : null}
            {changes.length ? <p className="notice warn">Changes pending</p> : null}
          </form>
        </div>

        <div className="availability-work">
          <div className="availability-chrome">
            <nav className="desk-tabs" aria-label="Availability sections" role="tablist">
              {TABS.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  role="tab"
                  className="desk-tab"
                  id={`availability-tab-${row.id}`}
                  aria-selected={tab === row.id}
                  aria-controls={`availability-panel-${row.id}`}
                  tabIndex={tab === row.id ? 0 : -1}
                  onKeyDown={event => {
                    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
                    event.preventDefault();
                    const delta = event.key === 'ArrowRight' ? 1 : -1;
                    const index = event.key === 'Home' ? 0 : event.key === 'End' ? TABS.length - 1 :
                      (TABS.indexOf(row) + delta + TABS.length) % TABS.length;
                    const next = TABS[index]!.id;
                    selectTab(next);
                    document.getElementById('availability-tab-' + next)?.focus();
                  }}
                  onClick={() => selectTab(row.id)}
                >
                  {row.label}
                </button>
              ))}
            </nav>
          </div>

          {tab === 'overview' && (
            <section
              id="availability-panel-overview"
              className="panel daily-panel availability-panel staff-day-summary"
              role="tabpanel"
              aria-labelledby="availability-tab-overview"
            >
              <div className="availability-panel-head">
                <h2>Overview</h2>
                <p className="availability-panel-date">{staffDate(selected)}</p>
              </div>
              <section className="calendar-day-bookings" aria-label="Bookings on selected date">
                <h3>Bookings ({selectedBookings.length})</h3>
                {selectedBookings.length ? (
                  <ul>
                    {selectedBookings.map((booking) => (
                      <li key={booking.id}>
                        <a href={`/staff/bookings/${booking.id}`}>
                          <strong>{booking.customer}</strong>
                          <span>{booking.packageName}{booking.time ? ` · ${booking.time}` : ''}</span>
                          <small>{booking.status}</small>
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No bookings on this date.</p>
                )}
              </section>
              <div className="daily-controls">
                <button className={`button small ${stock.closed ? 'light' : 'dark'}`} type="button" disabled={past} onClick={() => toggle('day', 'day')}>
                  {stock.closed ? 'Reopen this date' : 'Close day'}
                </button>
              </div>
              <p className={`notice${stock.closed ? ' warn' : ''}`}>{dayNotice}</p>
            </section>
          )}

          {tab === 'packages' && (
            <section
              className="panel daily-panel availability-panel"
              id="availability-panel-packages"
              role="tabpanel"
              aria-labelledby="availability-tab-packages"
            >
              <div className="availability-panel-head">
                <h2>Packages</h2>
                <p className="availability-panel-date">{staffDate(selected)}</p>
              </div>
              <p className="avail-hint">Block a package to stop new bookings of it on this date. Shortfalls link out to Inventory and Packages Stock.</p>
              {state.packages.map((pkg) => {
                const overridden = stock.packages.includes(pkg.id);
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
                        aria-pressed={overridden}
                        aria-label={`${overridden ? 'Allow' : 'Block'} ${pkg.name} on ${staffDate(selected)}`}
                        onClick={() => toggle('packages', pkg.id)}
                      >
                        {overridden ? 'Allow on this date' : 'Block for this date'}
                      </button>
                    </div>
                    {!past && !details.available && (
                      <details className="ops-ledger">
                        <summary>Why unavailable?</summary>
                        {details.messages.map((message) => <p key={message}>{message}</p>)}
                        {details.sources.map(([source, reason]) => (
                          <div className="availability-reason" key={source}>
                            <b>{source.startsWith('package:') ? 'Package setup' : source.slice(5)}</b>
                            <small>{reason}</small>
                            {reason.startsWith('Not enough') && (
                              <>
                                {missingStock?.[source]?.map((part) => (
                                  <div className="availability-component" key={part.sku}>
                                    <span>{stockNames[part.sku] ?? part.sku} · {part.available} available, {part.quantity} needed</span>
                                    <a href={`/staff/inventory?sku=${encodeURIComponent(part.sku)}#stock-items`}>Edit count</a>
                                    <a href={`/staff/inventory?section=issues&sku=${encodeURIComponent(part.sku)}#stock-issues`}>Edit condition</a>
                                  </div>
                                ))}
                                <a href={`/staff/packages?mapping=${encodeURIComponent(source)}#stock-mappings`}>Change equipment used</a>
                              </>
                            )}
                          </div>
                        ))}
                      </details>
                    )}
                  </div>
                );
              })}
            </section>
          )}

          {tab === 'items' && (
            <section
              className="panel daily-panel availability-panel"
              id="availability-panel-items"
              role="tabpanel"
              aria-labelledby="availability-tab-items"
            >
              <div className="availability-panel-head">
                <h2>Items</h2>
                <p className="availability-panel-date">{staffDate(selected)}</p>
              </div>
              <p className="avail-hint">Block an item so it cannot be booked on this date. Reserved means an existing booking already holds it.</p>
              <label className="field stock-search">
                Find an item
                <input id="staff-item-search" type="search" placeholder="e.g. Candy Pool" value={query} onChange={(event) => { setQuery(event.target.value); remember('find', event.target.value); }} />
              </label>
              {!items.length && <p role="status">No items match. <button className="text-reset" type="button" onClick={() => { setQuery(''); remember('find', ''); }}>Clear search</button></p>}
              <div className="stock-list">
                {items.map((item) => {
                  const overridden = stock.items.includes(item.id);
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
                        aria-pressed={overridden}
                        aria-label={`${overridden ? 'Allow' : 'Block'} ${item.name} on ${staffDate(selected)}`}
                        onClick={() => toggle('items', item.id)}
                      >
                        {overridden ? 'Allow on this date' : 'Block for this date'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}

function itemNote(id: string, stock: ReturnType<typeof dayStock>, short: boolean): string {
  if (stock.reserved.includes(id)) return 'Reserved by a booking';
  if (stock.items.includes(id)) return 'Blocked by staff for this date';
  if (stock.closed) return 'Closed day';
  return short ? 'Shortfall — not enough stock' : 'Available';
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
