'use client';
import { useState } from 'react';
import { PackagePrice } from '../../components/booking/package-price';
import { MonthCalendar } from '../../components/booking/wizard';
import { monthOf, formatPartyDate } from '../../lib/booking/wizard';
import { bookingQuote, type AppState } from '../../lib/domain/booking';
import { packageCover } from '../../lib/marketing/landing';

export function DateEntry({ state }: { state: AppState }) {
  const [date, setDate] = useState<string | null>(null);
  const [month, setMonth] = useState(() => monthOf());
  const [show, setShow] = useState(false);
  return <main id="main-content" className="booking wrap date-entry">
    <h1>Choose a date</h1>
    <section className="panel">
      <MonthCalendar state={state} month={month} selected={date} onMonth={setMonth} onSelect={next => { setDate(next); setShow(false); }} />
      <button className="button dark" disabled={!date} onClick={() => setShow(true)}>See available packages</button>
    </section>
    {show && date && <section>
      <h2>Packages for {formatPartyDate(date)}</h2>
      <div className="package-picker">{state.packages.filter(pkg => !pkg.hidden).map(pkg => {
        const unavailable = bookingQuote(pkg, state, {}, date).errors.some(error => error.includes('unavailable for your date'));
        const summary = <>
          <img src={packageCover(pkg.art, pkg.coverItem ? state.itemImages?.[pkg.coverItem] : undefined)} alt="" />
          <small>{pkg.id === 'custom' ? 'Custom package' : `Package ${Number(pkg.no)}`}</small>
          <b>{pkg.name}</b><PackagePrice packageInfo={pkg} />
        </>;
        return unavailable
          ? <div className="package-choice unavailable-package" key={pkg.id}>{summary}<span className="booking-stock-badge">Unavailable on this date</span></div>
          : <a className="package-choice" key={pkg.id} href={`/book/${pkg.id}?date=${date}`}>{summary}</a>;
      })}</div>
    </section>}
  </main>;
}
