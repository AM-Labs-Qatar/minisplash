'use client';
import { useState } from 'react';
import { PackagePrice } from '../../../components/booking/package-price';
import { MonthCalendar } from '../../../components/booking/wizard';
import { monthOf, formatPartyDate } from '../../../lib/booking/wizard';
import { bookingQuote, type AppState } from '../../../lib/domain/booking';
import type { AppLocale } from '../../../lib/i18n/config';
import { messages, t } from '../../../lib/i18n/messages';
import { withLocale } from '../../../lib/i18n/path';
import { catalogLabel } from '../../../lib/i18n/catalog';
import { packageKindLabel } from '../../../lib/i18n/wizard-display';
import { packageCover } from '../../../lib/marketing/landing';

export function DateEntry({ state, locale }: { state: AppState; locale: AppLocale }) {
  const [date, setDate] = useState<string | null>(null);
  const [month, setMonth] = useState(() => monthOf());
  const [show, setShow] = useState(false);
  const copy = messages(locale);
  return <main id="main-content" className="booking wrap date-entry">
    <h1>{copy.wizard.headings.date}</h1>
    <section className="panel">
      <MonthCalendar state={state} month={month} selected={date} locale={locale} onMonth={setMonth} onSelect={next => { setDate(next); setShow(false); }} />
      <button className="button dark" disabled={!date} onClick={() => setShow(true)}>{copy.dateEntry.seePackages}</button>
    </section>
    {show && date && <section>
      <h2>{t(copy.dateEntry.packagesFor, { date: formatPartyDate(date, locale) })}</h2>
      <div className="package-picker">{state.packages.filter(pkg => !pkg.hidden).map(pkg => {
        const unavailable = bookingQuote(pkg, state, {}, date).errors.some(error => error.includes('unavailable for your date'));
        const summary = <>
          <img src={packageCover(pkg.art, pkg.coverItem ? state.itemImages?.[pkg.coverItem] : undefined)} alt="" />
          <small>{packageKindLabel(locale, pkg)}</small>
          <b>{catalogLabel(locale, pkg.name)}</b><PackagePrice packageInfo={pkg} locale={locale} />
        </>;
        return unavailable
          ? <div className="package-choice unavailable-package" key={pkg.id}>{summary}<span className="booking-stock-badge">{copy.wizard.unavailableDate}</span></div>
          : <a className="package-choice" key={pkg.id} href={`${withLocale(`/book/${pkg.id}`, locale)}?date=${date}`}>{summary}</a>;
      })}</div>
    </section>}
  </main>;
}
