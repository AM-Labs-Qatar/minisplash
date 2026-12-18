'use client';

import { warehouseItemArchived } from '../../lib/operations/booking-stock';
import { Progress } from './progress';
import { PackagePrice } from './package-price';
import {ThemedSelect} from '../ui/themed-select';
import {POLICY_VERSION,englishDigits,qatarPhone} from '../../lib/domain/customer-policy';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { Addon, CustomMenu, PartyPackage } from '../../lib/domain/catalog';
import { chairOptionLabel, customChoiceGroups, GAMES, packageBenefits } from '../../lib/domain/catalog';
import { placeBooking } from '../../app/book/actions';
import {
  addonField,
  addonMenu,
  availability,
  bookingProgressTotal,
  bookingQuote,
  bookingStartingTotal,
  dataView,
  detailFieldErrors,
  hourlyQuote,
  deliveryChoices,
  GAMES_BUNDLE,
  isInsuranceLine,
  itemOpenOn,
  openGameCount,
  type AppState,
  type DetailField,
  type QuoteLine,
} from '../../lib/domain/booking';
import type { AppLocale } from '../../lib/i18n/config';
import { messages, t } from '../../lib/i18n/messages';
import { withLocale } from '../../lib/i18n/path';
import { catalogLabel } from '../../lib/i18n/catalog';
import { displayAvailability, displayQuoteLine, displayWizardMessage, formatHours, packageKindLabel } from '../../lib/i18n/wizard-display';
import { packageCoverFor } from '../../lib/marketing/landing';
import {
  advanceWizard,
  formatMonthTitle,
  formatPartyDate,
  formatQar,
  monthOf,
  newBookingId,
  weekdayLabels,
  WIZARD_STEPS,
  type WizardDraft,
  type WizardStep,
} from '../../lib/booking/wizard';
import { clearWizardSession, loadWizardSession, saveWizardSession } from '../../lib/booking/wizard-session';
import { Icon } from '../ui/icons';
import { DeliveryPin } from './pin-map';

import { originalProductImage } from '../../lib/domain/product-images';

type Choice = string | { name: string; price: number };
type ItemGroup = {
  id: string;
  name: string;
  item?: string;
  min: number;
  max: number;
  options: readonly Choice[];
};

export function BookingWizard({ pkg:initialPkg, state, initialDate=null, locale='en' }: { pkg: PartyPackage; state: AppState; initialDate?:string|null; locale?: AppLocale }) {
  const [pkg,setPkg]=useState(initialPkg);
  const packageDrafts=useRef<Record<string,WizardDraft>>({});
  const router = useRouter();
  const idRef = useRef<string | null>(null);
  const busy = useRef(false);
  const scroll = useRef<Partial<Record<WizardStep, number>>>({});
  const restoreY = useRef(0);
  const [triedItems, setTriedItems] = useState(false);
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState<WizardStep>(initialDate?'items':'date');
  const [date, setDate] = useState<string | null>(initialDate);
  const [month, setMonth] = useState(() => monthOf(initialDate ?? undefined));
  const [draft, setDraft] = useState<WizardDraft>({});
  const [message, setMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<DetailField, string>>>({});
  const [gateway, setGateway] = useState(false);
  const [lockedTotal, setLockedTotal] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const quoted = date ? bookingQuote(pkg, state, draft, date) : null;
  const progressTotal = quoted ? bookingProgressTotal(quoted.lines) : bookingStartingTotal(pkg, state.custom);
  const runningTotal = step === 'checkout' && quoted ? quoted.total : progressTotal;
  const wizard = messages(locale).wizard;

  useEffect(() => {
    const saved = loadWizardSession(initialPkg.id);
    if (saved && (!initialDate || saved.date === initialDate)) {
      const matched = state.packages.find((item) => item.id === saved.packageId && !item.hidden) ?? initialPkg;
      setPkg(matched);
      const available = saved.date && availability(state, saved.date) === 'Available' ? saved.date : null;
      setStep(available ? saved.step : 'date');
      setDate(available);
      if (available) setMonth(monthOf(available));
      setDraft(saved.draft);
      // Reload at review so the amount is explicitly confirmed again.
      setGateway(false);
    }
    setReady(true);
  }, [initialPkg, state, initialDate]);

  useEffect(() => {
    if (!ready) return;
    saveWizardSession({ packageId: pkg.id, step, date, draft, gateway });
  }, [ready, pkg.id, step, date, draft, gateway]);

  function patchDraft(next: WizardDraft, cleared?: DetailField | DetailField[]) {
    setDraft(next);
    if (!cleared) return;
    const remaining = detailFieldErrors(dataView(next));
    if (!Object.keys(remaining).length) setMessage('');
    const keys = Array.isArray(cleared) ? cleared : [cleared];
    setFieldErrors((current) => {
      let changed = false;
      const copy = { ...current };
      for (const key of keys) {
        if (copy[key]) {
          if (remaining[key]) copy[key] = remaining[key];
          else delete copy[key];
          changed = true;
        }
      }
      return changed ? copy : current;
    });
  }

  function focusDetailField(field: DetailField) {
    window.requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(`[data-field="${field}"]`);
      target?.focus();
      target?.scrollIntoView({ block: 'center', behavior: 'instant' });
    });
  }

  useEffect(() => {
    document.getElementById('wizard-heading')?.focus({ preventScroll: true });
    window.scrollTo({ top: restoreY.current, behavior: 'instant' });
    restoreY.current = 0;
  }, [step, gateway]);

  useEffect(() => {
    if (!message || (step === 'details' && Object.keys(fieldErrors).length)) return;
    const missing = document.querySelector<HTMLElement>('.choices[data-missing=true]');
    if (missing) { missing.focus(); return; }
    document.getElementById('booking-error')?.focus();
  }, [message, step, fieldErrors]);

  function switchPackage(next:PartyPackage){
    packageDrafts.current[pkg.id]=draft;
    const contact = Object.fromEntries(Object.entries(draft).filter(([key]) =>
      ['name','tel','email','area','house','zone','location','pin','notes'].includes(key)));
    setDraft({...packageDrafts.current[next.id], ...contact, termsAccepted:[]});setPkg(next);setMessage('');setFieldErrors({});idRef.current=null;
    window.history.replaceState(null,'',`${withLocale(`/book/${next.id}`, locale)}${date?'?date='+date:''}`);
  }
  function goToStep(next: WizardStep) {
    if (WIZARD_STEPS.indexOf(next) >= WIZARD_STEPS.indexOf(step)) return;
    restoreY.current = scroll.current[next] ?? 0;
    setDraft(current => ({ ...current, termsAccepted: [] }));
    setStep(next);
    setMessage('');
    setFieldErrors({});
    setTriedItems(false);
  }

  function back() {
    if (gateway) {
      restoreY.current = scroll.current.checkout ?? 0;
      setMessage('');
      setGateway(false);
    } else goToStep(WIZARD_STEPS[WIZARD_STEPS.indexOf(step) - 1] ?? 'date');
  }

  function continueWizard(event: FormEvent) {
    event.preventDefault();
    scroll.current[step] = window.scrollY;
    setTriedItems(step === 'items' || step === 'addons');
    const result = advanceWizard({ step, date, draft, pkg, state });
    if (!result.ok) {
      if (step === 'details') {
        const fields = detailFieldErrors(dataView(draft));
        setFieldErrors(fields);
        const first = (['name', 'tel', 'email', 'area', 'house', 'zone', 'location', 'pin'] as const).find((key) => fields[key]);
        setMessage(first ? messages('en').wizard.errors.fixHighlighted : result.message);
        if (first) focusDetailField(first);
        return;
      }
      setFieldErrors({});
      setMessage(result.message);
      return;
    }
    setTriedItems(false);
    setFieldErrors({});
    setMessage('');
    if (step === 'items' && date) {
      const menu = addonMenu(pkg, state, draft, date);
      const allowed = new Set([...menu.featured, ...menu.rest, ...menu.seating].map((item) => addonField(item.name)));
      setDraft((current) => {
        const next = { ...current };
        for (const key of Object.keys(next)) {
          if (key.startsWith('addon-') && !allowed.has(key)) delete next[key];
        }
        return next;
      });
    }
    if (step === 'checkout') {
      if(single(draft,'termsAccepted')!=='yes'){setMessage(messages('en').wizard.errors.acceptPolicy);return;}
      if (!date) return;
      setLockedTotal(bookingQuote(pkg, state, draft, date).total);
      setGateway(true);
      return;
    }
    setStep(result.step);
  }

  async function approve() {
    if (busy.current || !date || lockedTotal === null) return;
    busy.current = true;
    setPending(true);
    const id = idRef.current ?? newBookingId(crypto.getRandomValues(new Uint8Array(5)));
    idRef.current = id;
    try {
      const result = await placeBooking({ id, packageId: pkg.id, date, draft, total: lockedTotal });
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      if (result.payUrl) {
        window.location.assign(result.payUrl);
        return;
      }
      const secret = encodeURIComponent(result.confirm);
      clearWizardSession();
      router.push(`${withLocale(`/book/${pkg.id}/done/${result.receipt.id}`, locale)}?c=${secret}`);
    } catch {
      setMessage(messages('en').wizard.errors.paymentFailed);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  if (gateway && date && lockedTotal !== null) {
    return (
      <main id="main-content" tabIndex={-1} className="booking">
        <div className="wrap">
          <div className="gateway panel">
            <div className="gateway-top">
              <div>
                <b className="gateway-wordmark">Mini Splash</b>
                <span>{wizard.gatewaySecure}</span>
              </div>
              <span className="badge">{wizard.gatewayCard}</span>
            </div>
            <h1 id="wizard-heading" tabIndex={-1}>{wizard.payTitle}</h1>
            <p>{catalogLabel(locale, pkg.name)}, {formatPartyDate(date, locale)}</p>
            <div className="gateway-amount">
              <span>{wizard.amountDue}</span>
              <strong>{formatQar(lockedTotal)}</strong>
            </div>
            <div className="gateway-method">
              <Icon name="card" />
              <div><strong>{wizard.cardPayment}</strong><br /><small>{wizard.invoiceOnSuccess}</small></div>
            </div>
            <p className="muted">{wizard.gatewayNote}</p>
            {message ? <p id="booking-error" className="error" role="alert" tabIndex={-1}>{displayWizardMessage(locale, message)}</p> : null}
            <button className="button dark wide" type="button" onClick={approve} disabled={pending}>
              {pending ? wizard.working : t(wizard.payAmount, { amount: formatQar(lockedTotal) })}
            </button>
            <div className="gateway-actions">
              <button className="link-button" type="button" onClick={back}>{wizard.backToCheckout}</button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main id="main-content" tabIndex={-1} className="booking">
      <div className="wrap">
        <a className="crumb" href={`${withLocale('/', locale)}#packages`}><Icon name="back" /> {wizard.allPackages}</a>
        <div className="booking-title">
          <h1 id="wizard-heading" tabIndex={-1}>{wizard.headings[step]}</h1>
          {date && step !== 'date' ? <p>{formatPartyDate(date, locale)}</p> : null}
        </div>
        <Progress step={step} locale={locale} onBack={goToStep} />
        <form id="booking-form" className="booking-grid" noValidate onSubmit={continueWizard}>
          <section className="panel wizard-panel" data-attempted={triedItems} onChange={() => setMessage('')}>
            {step === 'date' ? (
              <MonthCalendar
                state={state}
                month={month}
                selected={date}
                locale={locale}
                onMonth={setMonth}
                onSelect={(next) => {
                  setDate(next);
                  const url = new URL(location.href);
                  url.searchParams.set('date', next);
                  history.replaceState(null, '', url);
                  setMessage('');
                }}
              />
            ) : null}
            {step === 'items' && date && <>
              <div className="package-picker" role="group" aria-label={wizard.choosePackage}>
                {state.packages.filter(item => !item.hidden).map(item => {
                  const selected = pkg.id === item.id;
                  const unavailable = bookingQuote(item, state, {}, date).errors.some(error => error.includes('unavailable for your date'));
                  return <button type="button" key={item.id} className="package-choice" aria-pressed={selected}
                    disabled={unavailable} onClick={() => !selected && switchPackage(item)}>
                    {selected && <span className="choice-mark"><Icon name="check" /></span>}
                    <img src={packageCoverFor(item, state.itemImages)} alt="" />
                    <small>{packageKindLabel(locale, item)}</small>
                    <b>{catalogLabel(locale, item.name)}</b>
                    <PackagePrice packageInfo={item} locale={locale} />
                    {unavailable && <span className="booking-stock-badge">{wizard.unavailableDate}</span>}
                  </button>;
                })}
              </div>
              <h2>{catalogLabel(locale, pkg.name)}</h2>
              {pkg.age && <p className="package-age">{t(wizard.ages, { age: pkg.age })}</p>}
              <ItemsStep pkg={pkg} state={state} date={date} draft={draft} onDraft={setDraft} locale={locale} />
            </>}
            {step === 'addons' && date ? <AddonsStep pkg={pkg} state={state} date={date} draft={draft} onDraft={setDraft} locale={locale} /> : null}
            {step === 'details' ? (
              <DetailsStep draft={draft} settings={state.custom} errors={fieldErrors} onDraft={patchDraft} locale={locale} />
            ) : null}
            {step === 'checkout' && quoted && date ? (
              <CheckoutStep pkg={pkg} state={state} date={date} draft={draft} lines={quoted.lines} total={quoted.total} onDraft={setDraft} locale={locale} />
            ) : null}
            {message ? <p id="booking-error" className="error" role="alert" tabIndex={-1}>{displayWizardMessage(locale, message)}</p> : null}
          </section>
          <div className="booking-dock">
            {step === 'checkout' && single(draft, 'termsAccepted') !== 'yes' &&
              <a className="policy-reminder" href="#booking-policy">{wizard.errors.acceptPolicy}</a>}
            {step === 'date' && !date && <p id="date-hint" role="status">{wizard.pickDate}</p>}
            <div className="booking-dock-inner">
              <div className="booking-running-total" role="status" aria-live="polite" aria-atomic="true">
                <span>{wizard.estimatedTotal}</span>
                <strong>{formatQar(runningTotal)}</strong>
              </div>
              <div className="booking-dock-actions">
                {step !== 'date' && (
                  <button className="button light booking-dock-back" type="button" aria-label={wizard.back} onClick={back}>
                    <Icon name="back" /><span>{wizard.back}</span>
                  </button>
                )}
                <button className="button dark booking-dock-next" type="submit" aria-label={wizard.actions[step]} aria-describedby={step === 'date' && !date ? 'date-hint' : step === 'checkout' && single(draft, 'termsAccepted') !== 'yes' ? 'policy-hint' : undefined}
                  disabled={(step === 'date' && !date) || (step === 'checkout' && single(draft, 'termsAccepted') !== 'yes')}>
                  <span className="booking-action-full">{wizard.actions[step]}</span>
                  <span className="booking-action-compact">{step === 'checkout' ? wizard.compactPay : step === 'details' ? wizard.compactReview : wizard.compactContinue}</span>
                  <Icon name="arrow" />
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </main>
  );
}

export function MonthCalendar({
  state,
  month,
  selected,
  onMonth,
  onSelect,
  locale = 'en',
}: {
  state: AppState;
  month: { year: number; month: number };
  selected: string | null;
  onMonth: (next: { year: number; month: number }) => void;
  onSelect: (date: string) => void;
  locale?: AppLocale;
}) {
  const wizard = messages(locale).wizard;
  const start = new Date(Date.UTC(month.year, month.month, 1));
  const days = new Date(Date.UTC(month.year, month.month + 1, 0)).getUTCDate();
  const currentKey = monthOf().year * 12 + monthOf().month;
  const visibleKey = month.year * 12 + month.month;
  const title = formatMonthTitle(month.year, month.month, locale);
  return (
    <div className="calendar">
      <div className="calendar-head">
        <button type="button" aria-label={wizard.previousMonth} disabled={visibleKey <= currentKey} onClick={() => onMonth(shiftMonth(month, -1))}>
          <Icon name="previous" />
        </button>
        <strong aria-live="polite">{title}</strong>
        <button type="button" aria-label={wizard.nextMonth} onClick={() => onMonth(shiftMonth(month, 1))}>
          <Icon name="next" />
        </button>
      </div>
      <div className="calendar-grid">
        {weekdayLabels(locale).map((day, index) => <span className="day-name" key={index}>{day}</span>)}
        {Array.from({ length: start.getUTCDay() }, (_, index) => <span key={`pad-${index}`} />)}
        {Array.from({ length: days }, (_, index) => {
          const day = index + 1;
          const value = isoDate(month.year, month.month, day);
          const status = availability(state, value);
          const open = status === 'Available';
          return (
            <button
              type="button"
              key={value}
              className="day"
              data-date={value}
              aria-label={`${formatPartyDate(value, locale)}, ${displayAvailability(locale, status)}`}
              aria-pressed={value === selected}
              disabled={!open}
              onClick={() => onSelect(value)}
            >
              {day}
              {value === selected ? <Icon name="check" /> : open ? <i className="day-dot" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </div>

    </div>
  );
}

function ItemsStep({
  pkg,
  state,
  date,
  draft,
  onDraft,
  locale,
}: {
  pkg: PartyPackage;
  state: AppState;
  date: string;
  draft: WizardDraft;
  onDraft: (draft: WizardDraft) => void;
  locale: AppLocale;
}) {
  const wizard = messages(locale).wizard;
  return (
    <>
      {packageBenefits(pkg).length > 0 ? (
        <section className="included">
          <h3>{wizard.included}</h3>
          <ul>
            {packageBenefits(pkg).map((feature) => (
              <li key={feature}><Icon name="check" />{catalogLabel(locale, feature)}</li>
            ))}
          </ul>
        </section>
      ) : null}
      {pkg.fixed.length ? (
        <section className="package-lineup" aria-labelledby="package-lineup-heading">
          <h3 id="package-lineup-heading">{wizard.inPackage}</h3>
          <div className="line-items product-list">
            {pkg.fixed.map((item) => {
              const src = productSrc(item, state.itemImages);
              if (!src) return <span className="pill" key={item}>{catalogLabel(locale, item)}</span>;
              return (
                <figure key={item}>
                  <img src={src} alt="" />
                  <figcaption>{catalogLabel(locale, item)}</figcaption>
                </figure>
              );
            })}
          </div>
        </section>
      ) : null}
      {itemGroups(pkg, state.custom).map((group) => (
        <ChoiceGroup key={group.id} group={group} state={state} date={date} draft={draft} onDraft={onDraft} locale={locale} />
      ))}
    </>
  );
}

export function AddonsStep({
  pkg,
  state,
  date,
  draft,
  onDraft,
  locale = 'en',
}: {
  pkg: PartyPackage;
  state: AppState;
  date: string;
  draft: WizardDraft;
  onDraft: (draft: WizardDraft) => void;
  locale?: AppLocale;
}) {
  const menu = addonMenu(pkg, state, draft, date);
  const gamesReady = openGameCount(state, date) >= GAMES_BUNDLE.min;
  const all = [...menu.featured, ...menu.rest];
  const selected = all.filter(item => Number(single(draft, addonField(item.name))) > 0);
  const unselected = (item: Addon) => !Number(single(draft, addonField(item.name)));
  const remaining = all.filter(unselected);
  const recommended = remaining.slice(0, 4);
  const other = remaining.slice(4);
  const wizard = messages(locale).wizard;
  return (
    <>
      {recommended.length > 0 && (
        <>
          <h3 className="wizard-subtitle">{wizard.recommendedAddons}</h3>
          <div className="addon-grid">
            {recommended.map((item) => <AddonCard key={item.name} images={state.itemImages} item={item} draft={draft} onDraft={onDraft} locale={locale} />)}
          </div>
        </>
      )}
      {!all.length && <p className="notice">{wizard.noneAvailable}</p>}
      {selected.length ? <section className="selected-addons" aria-label={wizard.addedToParty}><h3 className="wizard-subtitle">{wizard.addedToParty}</h3><div className="selected-addon-list">{selected.map(item=><AddonCard key={item.name} images={state.itemImages} item={item} draft={draft} onDraft={onDraft} locale={locale}/>)}</div></section> : null}
      {pkg.id === 'custom' ? (
        <>
          <fieldset className="choices">
            <legend>{t(wizard.gamesBundle, { price: formatQar(state.custom.games) })}</legend>
            <label className="choice">
              <input
                type="checkbox"
                name="games"
                checked={Object.hasOwn(draft, 'games')}
                disabled={!gamesReady}
                onChange={(event) => onDraft(event.target.checked ? { ...draft, games: ['yes'] } : omit(draft, 'games'))}
              />
              {gamesReady ? wizard.addGames : wizard.gamesShort}
            </label>
          </fieldset>
          {Object.hasOwn(draft, 'games') && gamesReady ? (
            <ChoiceGroup
              group={{ id: 'games', name: wizard.gamesName, min: GAMES_BUNDLE.min, max: GAMES_BUNDLE.max, options: GAMES }}
              state={state}
              date={date}
              draft={draft}
              onDraft={onDraft}
              locale={locale}
            />
          ) : null}
          {state.custom.seating.length ? <ChoiceGroup
            group={customChoiceGroups(state.custom)[2]}
            state={state}
            date={date}
            draft={draft}
            onDraft={onDraft}
            locale={locale}
          /> : null}
          <label className="field addon-field">
            {t(wizard.extraChairs, { price: formatQar(state.custom.chair) })}
            {!itemOpenOn(state, date, 'Chair Only') && <span>{wizard.unavailableDate}</span>}
            <input
              type="number"
              name="chairs"
              min={0}
              max={100}
              step={1}
              value={single(draft, 'chairs') || '0'}
              disabled={!itemOpenOn(state, date, 'Chair Only')}
              onChange={(event) => onDraft(withSingle(draft, 'chairs', event.target.value === '0' ? '' : event.target.value))}
            />
          </label>
        </>
      ) : null}
      {pkg.id !== 'custom' && menu.seating.length ? (
        <label className="field addon-field">
          {wizard.chairs}
          <ThemedSelect
            name={addonField(menu.seating[0]?.name ?? '10 kids')}
            label={wizard.chairs}
            placeholder={wizard.selectQuantity}
            locale={locale}
            value={single(draft, addonField(menu.seating[0]?.name ?? '10 kids'))}
            onChange={(event) => onDraft(withSingle(draft, addonField(menu.seating[0]?.name ?? '10 kids'), event.target.value))}
          >
            <option value="">{wizard.none}</option>
            {menu.seating.map((item) => (
              <option key={item.name} value={item.name}>
                <span>{catalogLabel(locale, chairOptionLabel(item.name))}</span>
                <span className="option-side">{formatQar(item.price)}</span>
              </option>
            ))}
          </ThemedSelect>
        </label>
      ) : null}
      {other.length ? (
        <details className="all-addons">
          <summary>{t(wizard.moreAddons, { count: other.length })}</summary>
          <div className="addon-grid">
            {other.map((item) => <AddonCard key={item.name} images={state.itemImages} item={item} draft={draft} onDraft={onDraft} locale={locale} />)}
          </div>
        </details>
      ) : null}
    </>
  );
}

export function DetailsStep({
  draft,
  settings,
  errors = {},
  onDraft,
  locale = 'en',
}: {
  draft: WizardDraft;
  settings: CustomMenu;
  errors?: Partial<Record<DetailField, string>>;
  onDraft: (draft: WizardDraft, cleared?: DetailField | DetailField[]) => void;
  locale?: AppLocale;
}) {
  const wizard = messages(locale).wizard;
  const show = (message: string) => displayWizardMessage(locale, message);
  return (
    <div className="details-sections">
      <p className="muted">{wizard.requiredHint}</p>
      <section className="detail-block" aria-labelledby="customer-details-heading">
        <h3 id="customer-details-heading">{wizard.customerDetails}</h3>
        <div className="field-grid detail-fields">
          <label className={`field full${errors.name ? ' is-invalid' : ''}`}>
            {wizard.fullName}
            <input
              name="name"
              required data-field="name"
              maxLength={100}
              autoComplete="name"
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={errors.name ? 'error-name' : undefined}
              value={single(draft, 'name')}
              onChange={(event) => onDraft(withSingle(draft, 'name', event.target.value), 'name')}
            />
            {errors.name ? <span id="error-name" className="field-error" role="alert">{show(errors.name)}</span> : null}
          </label>
          <label className={`field full${errors.tel ? ' is-invalid' : ''}`}>
            {wizard.phone}
            <span className={`phone-field${errors.tel ? ' is-invalid' : ''}`}>
              <span className="dial-code" aria-hidden="true">
                <svg className="dial-flag" viewBox="0 0 30 20" focusable="false"><rect width="30" height="20" fill="#8A1538"/><path fill="#fff" d="M0 0h10l2.4 2-2.4 2 2.4 2-2.4 2 2.4 2-2.4 2 2.4 2-2.4 2 2.4 2-2.4 2H0z"/></svg>
                <span>+974</span>
              </span>
              <input
                name="tel"
                required data-field="tel"
                type="tel"
                inputMode="numeric"
                maxLength={8}
                autoComplete="tel-national"
                placeholder={wizard.phonePlaceholder}
                aria-invalid={errors.tel ? true : undefined}
                aria-describedby={errors.tel ? 'error-tel' : undefined}
                value={single(draft, 'tel')}
                onChange={(event) => onDraft(withSingle(draft, 'tel', qatarPhone(event.target.value).replace(/\D/g, '').slice(0, 8)), 'tel')}
              />
            </span>
            {errors.tel ? <span id="error-tel" className="field-error" role="alert">{show(errors.tel)}</span> : null}
          </label>
          <label className={`field full${errors.email ? ' is-invalid' : ''}`}>
            {wizard.emailOptional}
            <input
              name="email"
              data-field="email"
              type="email"
              maxLength={100}
              autoComplete="email"
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? 'error-email' : undefined}
              value={single(draft, 'email')}
              onChange={(event) => onDraft(withSingle(draft, 'email', event.target.value), 'email')}
            />
            {errors.email ? <span id="error-email" className="field-error" role="alert">{show(errors.email)}</span> : null}
          </label>
        </div>
      </section>
      <section className="detail-block" aria-labelledby="delivery-details-heading">
        <h3 id="delivery-details-heading">{wizard.deliveryDetails}</h3>
        <p className="muted delivery-fee-note">{settings.outside !== settings.inside ? t(wizard.deliveryFeeOutside, { inside: formatQar(settings.inside), outside: formatQar(settings.outside) }) : t(wizard.deliveryFee, { amount: formatQar(settings.inside) })}</p>
        <div className="field-grid detail-fields">
          <div className={`field full${errors.area ? ' is-invalid' : ''}`}>
            <span className="field-label" id="delivery-area-label">{wizard.deliveryArea}</span>
            <ThemedSelect
              name="area"
              label={wizard.deliveryArea}
              placeholder={wizard.searchOrChoose}
              locale={locale}
              searchable
              emptyFallback={{ value: 'Outside Doha', label: catalogLabel(locale, 'Outside Doha') }}
              invalid={Boolean(errors.area)}
              describedBy={errors.area ? 'error-area' : undefined}
              value={single(draft, 'area')}
              onChange={(event) => onDraft(withSingle(draft, 'area', event.target.value), 'area')}
            >
              <option value=""></option>
              {deliveryChoices(settings).map(({ zone, label, fee, areas }) => (
                <optgroup key={zone} label={t(wizard.zoneDelivery, { label: catalogLabel(locale, label), fee: formatQar(fee) })}>
                  {areas.map((area) => <option key={area} value={area}>{catalogLabel(locale, area)}</option>)}
                </optgroup>
              ))}
            </ThemedSelect>
            {errors.area ? <span id="error-area" className="field-error" role="alert">{show(errors.area)}</span> : null}
          </div>
          <fieldset className="address-plate full">
            <legend>{wizard.deliveryAddress}</legend>
            <p>{wizard.addressPlateHint}</p>
            <div className="plate-grid">
              {([['house', 'Building No.', 'رقم المبنى'], ['zone', 'Zone', 'منطقة'], ['location', 'Street', 'شارع']] as const).map(([key, label, arabic]) => (
                <label className={`plate-field${errors[key] ? ' is-invalid' : ''}`} key={key}>
                  {label}
                  <span lang="ar" dir="rtl">{arabic}</span>
                  <input
                    name={key}
                    required data-field={key}
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="0"
                    aria-invalid={errors[key] ? true : undefined}
                    aria-describedby={errors[key] ? `error-${key}` : undefined}
                    value={single(draft, key)}
                    onChange={(event) => onDraft(withSingle(draft, key, englishDigits(event.target.value).replace(/[^0-9]/g, '')), key)}
                  />
                  {errors[key] ? <span id={`error-${key}`} className="field-error" role="alert">{show(errors[key])}</span> : null}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="full" aria-describedby={errors.pin ? 'error-pin' : undefined}>
            <DeliveryPin locale={locale} value={single(draft, 'pin')} onChange={(value) => onDraft(withSingle(draft, 'pin', value), 'pin')} />
            {errors.pin ? <span id="error-pin" className="field-error" role="alert">{show(errors.pin)}</span> : null}
          </div>
          <label className="field full">
            {wizard.partyNotes}
            <textarea name="notes" maxLength={600} value={single(draft, 'notes')} onChange={(event) => onDraft(withSingle(draft, 'notes', event.target.value))} />
          </label>
        </div>
      </section>
    </div>
  );
}

function ChoiceGroup({
  group,
  state,
  date,
  draft,
  onDraft,
  locale,
}: {
  group: ItemGroup;
  state: AppState;
  date: string;
  draft: WizardDraft;
  onDraft: (draft: WizardDraft) => void;
  locale: AppLocale;
}) {
  const wizard = messages(locale).wizard;
  const key = `opt-${group.id}`;
  const selected = draft[key] ?? [];
  const full = Number.isFinite(group.max) && selected.length >= group.max;
  const hint = choiceHint(wizard, group);
  return (
    <fieldset className="choices" data-missing={selected.length < group.min} tabIndex={-1}>
      <legend>{group.item ? `${group.item}: ` : ''}{catalogLabel(locale, group.name)} <small>{hint}</small></legend>
      {full && group.max > 1 && <p className="muted" role="status">{wizard.swapChoice}</p>}
      {selected.length < group.min && <p className="choice-error">{hint} · {selected.length}/{group.min}</p>}
      <div className="choice-grid">
        {group.min === 0 && group.max === 1 ? (
          <label className="choice">
            <input
              type="radio"
              name={key}
              checked={selected.filter(Boolean).length === 0}
              onChange={() => onDraft(omit(draft, key))}
            />
            <span>{wizard.none}</span>
          </label>
        ) : null}
        {group.options.map((option) => {
          const choice = choiceOf(option);
          if (warehouseItemArchived(state.warehouse, choice.name)) return null;
          const unavailable = !itemOpenOn(state, date, choice.name);
          const checked = selected.includes(choice.name);
          const radio = group.max === 1;
          const src = productSrc(choice.name, state.itemImages);
          return (
            <label className="choice photo-choice" key={choice.name}>
              {src ? <img src={src} alt="" /> : <span className="addon-fallback"><Icon name="drop"/></span>}
              <span className="choice-caption">
                <input
                  type={radio ? 'radio' : 'checkbox'}
                  name={key}
                  value={choice.name}
                  checked={checked}
                  disabled={unavailable || (!radio && full && !checked)}
                  onChange={() => onDraft(toggleChoice(draft, group, choice.name))}
                />
                <span>
                  {catalogLabel(locale, chairOptionLabel(choice.name))}
                  {choice.price === null ? '' : `, ${formatQar(choice.price)}`}
                  {unavailable && <span className="booking-stock-badge">{wizard.unavailableDate}</span>}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function offerDetail(item: Addon, locale: AppLocale): string {
  const base = item.hourly ? hourlyQuote(item, 1) : null;
  if (base) return formatHours(locale, base.hours, true);
  return item.unit ? catalogLabel(locale, item.unit) : '';
}

function choiceHint(wizard: ReturnType<typeof messages>['wizard'], group: ItemGroup): string {
  if (group.min === group.max) return t(wizard.pickExact, { count: group.min });
  if (group.min === 0) return t(wizard.pickOptional, { count: group.max });
  if (Number.isFinite(group.max)) return t(wizard.pickRange, { min: group.min, max: group.max });
  return t(wizard.pickAtLeast, { count: group.min });
}

export function addAddon(draft: WizardDraft, item: Addon): WizardDraft {
  const field = addonField(item.name);
  const current = single(draft, field);
  const quantity = Number(current);
  const next = Number.isInteger(quantity) && quantity >= 1 ? current : '1';
  return { ...withSingle(draft, field, next), termsAccepted: [] };
}

function AddonCard({ item, draft, onDraft, images, locale }: { item: Addon; draft: WizardDraft; onDraft: (draft: WizardDraft) => void; images?: AppState["itemImages"]; locale: AppLocale }) {
  const wizard = messages(locale).wizard;
  const field = addonField(item.name);
  const value = Number(single(draft, field));
  const selected = Number.isInteger(value) && value >= 1;
  const src = productSrc(item.name, images);
  const detail = offerDetail(item, locale);
  const label = shownAddon(locale, item);
  const picture = src ? <img src={src} alt="" /> : <span className="addon-fallback"><Icon name="drop" /></span>;
  if (!selected) return (
    <button type="button" className="quick-addon addon-offer" onClick={() => onDraft(addAddon(draft, item))}>
      {picture}
      <b>{label}</b>
      <span className="addon-price">{formatQar(item.price)}</span>
      {detail ? <span className="addon-meta">{detail}</span> : null}
      <small className="addon-cta"><Icon name="plus" /> {wizard.addToParty}</small>
    </button>
  );
  const quoted = item.hourly ? hourlyQuote(item, value) : null;
  const cap = item.max ?? 1;
  const stepped = Boolean(item.hourly) || cap > 1;
  const lessLabel = item.hourly ? wizard.fewerHours : wizard.fewer;
  const moreLabel = item.hourly ? wizard.moreHours : wizard.more;
  const amount = quoted ? quoted.amount : item.price * value;
  const countLabel = quoted ? formatHours(locale, quoted.hours) : String(value);
  return (
    <div className={`added-addon-row${stepped ? ' is-stepped' : ''}`}>
      {src ? <img className="addon-thumb" src={src} alt="" /> : <span className="addon-fallback addon-thumb"><Icon name="drop" /></span>}
      <div className="addon-row-main">
        <div className="addon-row-top"><Icon name="check" />
          <b>{label}</b>
          <button type="button" className="remove-addon" aria-label={t(wizard.removeNamed, { name: label })} onClick={() => onDraft({ ...withSingle(draft, field, ''), termsAccepted: [] })}>{wizard.remove}</button>
        </div>
        {stepped ? (
          <div className="face-hours">
            <button type="button" disabled={value <= 1} aria-label={lessLabel} onClick={() => onDraft(withSingle(draft, field, String(value - 1)))}>−</button>
            <strong aria-live="polite">{countLabel}</strong>
            <button type="button" disabled={value >= cap} aria-label={moreLabel} onClick={() => onDraft(withSingle(draft, field, String(value + 1)))}>+</button>
            <span className="addon-row-price-line">
              <span className="addon-row-price">{formatQar(amount)}</span>
              {!quoted && item.unit ? <small>{catalogLabel(locale, item.unit)}</small> : null}
            </span>
          </div>
        ) : (
          <div className="addon-row-price-line">
            <span className="addon-row-price">{formatQar(item.price)}</span>
            {item.unit ? <small>{catalogLabel(locale, item.unit)}</small> : null}
          </div>
        )}
      </div>
    </div>
  );
}

export function CheckoutStep({
  pkg,
  state,
  date,
  draft,
  lines,
  total,
  onDraft,
  locale = 'en',
}: {
  pkg: PartyPackage;
  state: AppState;
  date: string;
  draft: WizardDraft;
  lines: QuoteLine[];
  total: number;
  onDraft: (draft: WizardDraft) => void;
  locale?: AppLocale;
}) {
  const menu = addonMenu(pkg, state, draft, date);
  const extras = [...menu.featured, ...menu.rest];
  const chosen = extras.filter((item) => Number(single(draft, addonField(item.name))) > 0);
  const offers = extras.filter((item) => !Number(single(draft, addonField(item.name)))).slice(0, 4);
  const wizard = messages(locale).wizard;
  const packageLabel = packageKindLabel(locale, pkg);
  const phone = single(draft, 'tel');
  const address = t(wizard.reviewAddress, {
    house: single(draft, 'house'),
    zone: single(draft, 'zone'),
    street: single(draft, 'location'),
    area: catalogLabel(locale, single(draft, 'area')),
  });
  return (
    <>
      <div className="review-details">
        <div className="review-package">
          <img className="review-cover" src={packageCoverFor(pkg, state.itemImages)} alt="" />
          <div>
            <small>{packageLabel}</small>
            <b>{catalogLabel(locale, pkg.name)}</b>
          </div>
        </div>
        <div className="review-date">
          <span className="review-date-label">{wizard.deliveryDate}</span>
          <strong>{formatPartyDate(date, locale)}</strong>
        </div>
      </div>
      <QuoteLines lines={lines} total={total} locale={locale} />
      {chosen.length ? <div className="selected-addon-list">{chosen.map((item) => <AddonCard key={item.name} images={state.itemImages} item={item} draft={draft} onDraft={onDraft} locale={locale} />)}</div> : null}
      {offers.length > 0 && <div className="last-extras">
        <h3>{wizard.optionalAddons}</h3>
        <div className="quick-extras">
          {offers.map((item) => {
            const src = productSrc(item.name, state.itemImages);
            const detail = offerDetail(item, locale);
            return (
              <button type="button" className="quick-addon" key={item.name} onClick={() => onDraft(addAddon(draft, item))}>
                {src ? <img src={src} alt="" /> : <span className="addon-fallback"><Icon name="drop" /></span>}
                <b>{shownAddon(locale, item)}</b>
                <span className="addon-price">{formatQar(item.price)}</span>
                {detail ? <span className="addon-meta">{detail}</span> : null}
                <small className="addon-cta"><Icon name="plus" /> {wizard.addToBooking}</small>
              </button>
            );
          })}
        </div>
      </div>}
      <details className="review-customer">
        <summary>{wizard.customerDelivery}</summary>
        <dl className="review-customer-list">
          <div><dt>{wizard.reviewName}</dt><dd>{single(draft, 'name')}</dd></div>
          <div><dt>{wizard.reviewPhone}</dt><dd>+974 {phone}</dd></div>
          <div><dt>{wizard.reviewAddressLabel}</dt><dd>{address}</dd></div>
          <div><dt>{wizard.deliveryDate}</dt><dd>{formatPartyDate(date, locale)}</dd></div>
        </dl>
      </details>
      <div className="booking-terms"><label><input id="booking-policy" type="checkbox" checked={single(draft, 'termsAccepted') === 'yes'} onChange={(event) => onDraft({ ...draft, termsAccepted: [event.target.checked ? 'yes' : ''], policyVersion: [POLICY_VERSION] })} /><span>{wizard.termsBefore}<a href={withLocale('/policy', locale)} target="_blank" rel="noopener noreferrer">{wizard.termsLink}</a>{wizard.termsAfter}</span></label>
        {single(draft, 'termsAccepted') !== 'yes' && <p id="policy-hint" role="status">{wizard.errors.acceptPolicy}</p>}
      </div>
    </>
  );
}

function QuoteLines({ lines, total, locale }: { lines: QuoteLine[]; total: number; locale: AppLocale }) {
  const wizard = messages(locale).wizard;
  return (
    <div aria-live="polite">
      {lines.map((line, index) => {
        const insurance = isInsuranceLine(line);
        return (
          <div className="summary-row" key={`${line.name}-${index}`}>
            <span>
              {displayQuoteLine(locale, line.name)}
              {insurance ? <small className="quote-note">{wizard.insuranceReturned}</small> : null}
            </span>
            <b>{formatQar(line.amount ?? 0)}</b>
          </div>
        );
      })}
      <div className="summary-row total">
        <span>{wizard.estimatedTotal}</span>
        <span>{formatQar(total)}</span>
      </div>
    </div>
  );
}

function itemGroups(pkg: PartyPackage, custom: CustomMenu): ItemGroup[] {
  if (pkg.id === 'custom') {
    return [
      ...customChoiceGroups(custom).filter(group => group.id !== 'seating' && group.max > 0),
      ...pkg.groups,
    ];
  }
  return pkg.groups;
}

function shownAddon(locale: AppLocale, item: Pick<Addon, 'name' | 'label'>): string {
  return catalogLabel(locale, item.label || item.name);
}

function choiceOf(option: Choice): { name: string; price: number | null } {
  return typeof option === 'string' ? { name: option, price: null } : { name: option.name, price: option.price };
}

function toggleChoice(draft: WizardDraft, group: ItemGroup, name: string): WizardDraft {
  const key = `opt-${group.id}`;
  if (group.max === 1) return { ...draft, [key]: [name] };
  const current = draft[key] ?? [];
  const next = current.includes(name) ? current.filter((item) => item !== name) : [...current, name];
  if (Number.isFinite(group.max) && next.length > group.max) return draft;
  return { ...draft, [key]: next };
}

function single(draft: WizardDraft, key: string): string {
  return draft[key]?.[0] ?? '';
}

function withSingle(draft: WizardDraft, key: string, value: string): WizardDraft {
  if (!value) return omit(draft, key);
  return { ...draft, [key]: [value] };
}

function omit(draft: WizardDraft, key: string): WizardDraft {
  const next = { ...draft };
  delete next[key];
  return next;
}

export function productSrc(name: string, images?: AppState["itemImages"]): string | null {
  return images?.[name] ?? originalProductImage(name);
}

function shiftMonth(current: { year: number; month: number }, delta: number): { year: number; month: number } {
  const next = new Date(Date.UTC(current.year, current.month + delta, 1));
  return { year: next.getUTCFullYear(), month: next.getUTCMonth() };
}

function isoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
