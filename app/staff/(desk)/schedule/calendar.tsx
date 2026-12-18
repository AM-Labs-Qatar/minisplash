'use client';

import { parseIsoDate } from '../../../../lib/domain/booking';
import { Icon } from '../../../../components/ui/icons';
import { useEffect, useState, type ReactNode } from 'react';
import { staffDate, staffMonthTitle } from '../../../../lib/staff/desk';

export type ScheduleEvent = { id: string; date: string; name: string; packageName: string; status: string; area: string; times: { label: string; value: string }[]; supervisors: string[]; setup: string[]; warning?: string; editor?: ReactNode };
export function StaffCalendar({ events, today, management }: { events: ScheduleEvent[]; today: string; management: boolean }) {
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [year, monthNo] = month.split('-').map(Number);
  const lead = new Date(Date.UTC(year!, monthNo! - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(year!, monthNo!, 0)).getUTCDate();
  const selectedEvents = events.filter(event => event.date === selected);
  const future = events.filter(event => event.date >= today && !['Cancelled', 'Completed'].includes(event.status)).slice(0, 8);
  useEffect(() => {
    const day = new URLSearchParams(location.search).get('day');
    if (day && parseIsoDate(day)) { setSelected(day); setMonth(day.slice(0, 7)); }
  }, []);
  function choose(date: string) {
    setSelected(date);
    setMonth(date.slice(0, 7));
    const url = new URL(location.href);
    url.searchParams.set('day', date);
    history.replaceState(null, '', url);
  }
  function shift(by: number) { const date = new Date(Date.UTC(year!, monthNo! - 1 + by, 1)).toISOString().slice(0, 7); choose(`${date}-01`); }
  return <div className="team-schedule-layout">
    <div className="team-calendar-column">
      <section className="panel team-calendar" aria-label="Staff event calendar">
        <div className="calendar-head"><button type="button" aria-label="Previous month" onClick={() => shift(-1)}><Icon name="previous" /></button><h2>{staffMonthTitle(year!, monthNo! - 1)}</h2><button type="button" aria-label="Next month" onClick={() => shift(1)}><Icon name="next" /></button></div>
        <div className="team-calendar-grid">
          {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day => <span className="day-name" key={day}>{day}</span>)}
          {Array.from({length:lead},(_,i) => <span key={`lead-${i}`} />)}
          {Array.from({length:days},(_,i) => {const date = `${month}-${String(i+1).padStart(2,'0')}`;const count=events.filter(e => e.date===date && e.status!=='Cancelled').length;return <button type="button" key={date} aria-label={`${staffDate(date)}, ${count} events`} aria-pressed={date===selected} aria-current={date===today ? 'date' : undefined} onClick={() => choose(date)}><span>{i+1}</span>{count>0 && <small>{count}</small>}</button>;})}
        </div>
        <button className="button small light" type="button" onClick={() => choose(today)}>Today</button>
        <label className="field">Go to date<input type="date" value={selected} onChange={e => { if(e.target.value) choose(e.target.value); }} /></label>
      </section>
      <section className="panel"><h2>{management ? 'Upcoming events' : 'My upcoming events'}</h2>{!future.length && <p className="muted">No upcoming events assigned.</p>}<ul className="team-upcoming">{future.map(event => <li key={event.id}><button type="button" aria-pressed={selected === event.date} onClick={() => choose(event.date)}><strong>{staffDate(event.date)}</strong><span>{event.name} · {event.packageName}</span></button></li>)}</ul></section>
    </div>
    <section className="team-day-events" aria-live="polite" aria-label="Selected day events"><header><h2>{staffDate(selected)}</h2><p>{selectedEvents.length} {selectedEvents.length===1?'event':'events'}</p></header>
      {!selectedEvents.length && <div className="panel"><p>{management ? 'No events on this date. Choose a day with an event count.' : 'No assignments on this date. Choose a date with an event count.'}</p></div>}
      {selectedEvents.map(event => <article className="panel team-event" key={event.id}>
        <div className="team-event-heading"><div><small>{event.id}</small><h3>{event.name}</h3></div><span className="staff-role-badge">{event.status}</span></div>
        <p>{event.packageName}{event.area ? ` · ${event.area}` : ''}</p>
        <dl className="team-event-times">{event.times.map(time => <div key={time.label}><dt>{time.label}</dt><dd>{time.value || 'Not scheduled'}</dd></div>)}</dl>
        {event.editor ?? <div className="team-event-crew"><p><strong>Event supervisors:</strong> {event.supervisors.join(', ') || 'Not assigned'}</p><p><strong>Setup team:</strong> {event.setup.join(', ') || 'Not assigned'}</p></div>}
        {event.warning && <p className="notice warn">{event.warning}</p>}
        <a className="button small dark" href={`/staff/bookings/${encodeURIComponent(event.id)}`}>Open booking</a>
      </article>)}
    </section>
  </div>;
}
