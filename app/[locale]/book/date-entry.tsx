'use client';
import { useEffect, useState } from 'react';
import { PackagePrice } from '../../../components/booking/package-price';
import { MonthCalendar } from '../../../components/booking/wizard';
import { Progress } from '../../../components/booking/progress';
import { BookingDock } from '../../../components/booking/booking-dock';
import { Icon } from '../../../components/ui/icons';
import { monthOf, formatPartyDate } from '../../../lib/booking/wizard';
import { availability, bookingQuote, parseIsoDate, type AppState } from '../../../lib/domain/booking';
import type { AppLocale } from '../../../lib/i18n/config';
import { messages, t } from '../../../lib/i18n/messages';
import { withLocale } from '../../../lib/i18n/path';
import { catalogLabel } from '../../../lib/i18n/catalog';
import { packageKindLabel } from '../../../lib/i18n/wizard-display';
import { packageCoverFor } from '../../../lib/marketing/landing';

export function DateEntry({ state, locale }: { state: AppState; locale: AppLocale }) {
  const [date, setDate] = useState<string | null>(null);
  const [month, setMonth] = useState(() => monthOf());
  const [show, setShow] = useState(false);
  const { wizard, dateEntry } = messages(locale);

  useEffect(() => {
    function restore() {
      const query = new URLSearchParams(location.search);
      const day = query.get('date');
      const valid = day && parseIsoDate(day) && availability(state, day) === 'Available' ? day : null;
      setDate(valid);
      setMonth(monthOf(valid ?? undefined));
      setShow(Boolean(valid && query.has('packages')));
    }
    restore();
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [state]);

  function select(day: string, packages: boolean) {
    setDate(day);
    setShow(packages);
    const url = new URL(location.href);
    url.searchParams.set('date', day);
    if (packages) url.searchParams.set('packages', '1');
    else url.searchParams.delete('packages');
    if (packages) history.pushState(null, '', url);
    else history.replaceState(null, '', url);
    if (packages !== show) requestAnimationFrame(() => document.getElementById('entry-title')?.focus());
  }

  const packages = state.packages.filter(pkg => !pkg.hidden).map(pkg => ({
    pkg, unavailable: Boolean(date && bookingQuote(pkg, state, {}, date).errors.some(error => error.includes('unavailable for your date'))),
  }));

  return <main id="main-content" className="booking wrap date-entry">
    <div className="booking-title">
      <h1 id="entry-title" tabIndex={-1}>{show ? wizard.choosePackage : wizard.headings.date}</h1>
      {show && date && <p>{t(dateEntry.packagesFor, { date: formatPartyDate(date, locale) })}</p>}
    </div>
    <Progress locale={locale} step={show ? 'items' : 'date'} onBack={() => date && select(date, false)} />
    {show && date ? <section className="panel wizard-panel">
      {!packages.some(row => !row.unavailable) && <p role="status">{wizard.noPackages}</p>}
      <div className="package-picker">{packages.map(({ pkg, unavailable }) => {
        const summary = <>
          <img src={packageCoverFor(pkg, state.itemImages)} alt="" />
          <small>{packageKindLabel(locale, pkg)}</small>
          <b>{catalogLabel(locale, pkg.name)}</b><PackagePrice packageInfo={pkg} locale={locale} />
        </>;
        return unavailable
          ? <div className="package-choice unavailable-package" key={pkg.id}>{summary}<span className="booking-stock-badge">{wizard.unavailableDate}</span></div>
          : <a className="package-choice" key={pkg.id} href={withLocale('/book/' + pkg.id, locale) + '?date=' + date}>{summary}<Icon name="arrow" /></a>;
      })}</div>
      <button type="button" className="button light" onClick={() => select(date, false)}>{wizard.changeDate}</button>
    </section> : <section className="panel wizard-panel">
      <MonthCalendar state={state} month={month} selected={date} locale={locale} onMonth={setMonth} onSelect={day => select(day, false)} />
      <BookingDock><div className="booking-dock-inner entry-actions">
        <span role="status" id="date-hint">{date ? formatPartyDate(date, locale) : wizard.pickDate}</span>
        <button className="button dark" aria-describedby="date-hint" disabled={!date} onClick={() => date && select(date, true)}>{dateEntry.seePackages}<Icon name="arrow" /></button>
      </div></BookingDock>
    </section>}
  </main>;
}
