'use client';

import { warehouseItemArchived } from '../../lib/operations/booking-stock';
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
  bookingQuote,
  bookingStartingTotal,
  dataView,
  detailFieldErrors,
  hourlyQuote,
  deliveryChoices,
  GAMES_BUNDLE,
  itemOpenOn,
  openGameCount,
  type AppState,
  type DetailField,
  type QuoteLine,
} from '../../lib/domain/booking';
import { packageCover } from '../../lib/marketing/landing';
import {
  advanceWizard,
  DEMO_GATEWAY_NOTE,
  formatPartyDate,
  formatQar,
  monthOf,
  newBookingId,
  STEP_ACTION,
  STEP_HEADING,
  STEP_LABEL,
  WIZARD_STEPS,
  type WizardDraft,
  type WizardStep,
} from '../../lib/booking/wizard';
import { Icon } from '../ui/icons';
import { DeliveryPin } from './pin-map';

const PHOTOS = new Set([
  'water-guns', 'shaded-pool', 'infinity-slide', 'small-minisplash', 'sand-water-table',
  'shark-pool-with-sprinkler', 'face-painting', 'bubble-machine', 'dinosaur-sprinkler',
  'bubble-foam-liquid', 'waterfall-wall', 'castle-bounce', 'monster-knockout', 'space-sprinkler',
  'ball-pit', 'dodge-drench', 'palm-slide', 'little-seesaw', 'corner-house', 'foam-machine',
  'sunshade-pool', 'turbo-slide', 'rainbow-sprinkler', 'giant-connect-4', 'bouncy-pool',
  'garden-pool', 'double-water-slide', 'sunglasses-rental', 'candy-pool', 'big-minisplash',
  'hoop-pool', 'gorilla-sprinkler', 'slide', 'table-2-chairs', 'fb-sport', 'table-6-chairs',
  'happy-hop', 'roller-coaster',
]);

type Choice = string | { name: string; price: number };
type ItemGroup = {
  id: string;
  name: string;
  item?: string;
  min: number;
  max: number;
  options: readonly Choice[];
};

export function BookingWizard({ pkg:initialPkg, state, initialDate=null }: { pkg: PartyPackage; state: AppState; initialDate?:string|null }) {
  const [pkg,setPkg]=useState(initialPkg);
  const packageDrafts=useRef<Record<string,WizardDraft>>({});
  const router = useRouter();
  const idRef = useRef<string | null>(null);
  const busy = useRef(false);
  const [step, setStep] = useState<WizardStep>(initialDate?'items':'date');
  const [date, setDate] = useState<string | null>(initialDate);
  const [month, setMonth] = useState(() => monthOf());
  const [draft, setDraft] = useState<WizardDraft>({});
  const [message, setMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<DetailField, string>>>({});
  const [gateway, setGateway] = useState(false);
  const [lockedTotal, setLockedTotal] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const quoted = date ? bookingQuote(pkg, state, draft, date) : null;
  const runningTotal = quoted?.total ?? bookingStartingTotal(pkg, state.custom);

  function patchDraft(next: WizardDraft, cleared?: DetailField | DetailField[]) {
    setDraft(next);
    if (!cleared) return;
    const keys = Array.isArray(cleared) ? cleared : [cleared];
    setFieldErrors((current) => {
      let changed = false;
      const copy = { ...current };
      for (const key of keys) {
        if (copy[key]) {
          delete copy[key];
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
      target?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
  }

  useEffect(() => {
    document.getElementById('wizard-heading')?.focus();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [step, gateway]);

  useEffect(() => {
    if (!message) return;
    document.getElementById('booking-error')?.focus();
  }, [message]);

  function switchPackage(next:PartyPackage){
    packageDrafts.current[pkg.id]=draft;
    setDraft({...packageDrafts.current[next.id],termsAccepted:[]});setPkg(next);setMessage('');setFieldErrors({});idRef.current=null;
    window.history.replaceState(null,'',`/book/${next.id}${date?'?date='+date:''}`);
  }
  function goToStep(next:WizardStep){
    const currentIndex=WIZARD_STEPS.indexOf(step),nextIndex=WIZARD_STEPS.indexOf(next);
    if(nextIndex<=currentIndex){if(nextIndex<currentIndex)setDraft(current=>({...current,termsAccepted:[]}));setStep(next);setMessage('');setFieldErrors({});return;}
    for(let index=currentIndex;index<nextIndex;index++){
      const result=advanceWizard({step:WIZARD_STEPS[index]!,date,draft,pkg,state});
      if(!result.ok){
        if(WIZARD_STEPS[index]==='details'){
          const fields=detailFieldErrors(dataView(draft));
          setFieldErrors(fields);
          const first=(['name','tel','email','area','house','zone','location','pin'] as const).find((key)=>fields[key]);
          setMessage(first?'Please fix the highlighted fields.':result.message);
          if(first)focusDetailField(first);
        }else{setFieldErrors({});setMessage(result.message);}
        return;
      }
    }
    setStep(next);setMessage('');setFieldErrors({});
  }
  function back() {
    setMessage('');
    setFieldErrors({});
    if (gateway) {
      setGateway(false);
      return;
    }
    const index = WIZARD_STEPS.indexOf(step);
    if (index > 0) {setDraft(current=>({...current,termsAccepted:[]}));setStep(WIZARD_STEPS[index - 1] ?? 'date');}
  }

  function continueWizard(event: FormEvent) {
    event.preventDefault();
    const result = advanceWizard({ step, date, draft, pkg, state });
    if (!result.ok) {
      if (step === 'details') {
        const fields = detailFieldErrors(dataView(draft));
        setFieldErrors(fields);
        const first = (['name', 'tel', 'email', 'area', 'house', 'zone', 'location', 'pin'] as const).find((key) => fields[key]);
        setMessage(first ? 'Please fix the highlighted fields.' : result.message);
        if (first) focusDetailField(first);
        return;
      }
      setFieldErrors({});
      setMessage(result.message);
      return;
    }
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
      if(single(draft,'termsAccepted')!=='yes'){setMessage('Check the following box to accept the customer policy.');return;}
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
      router.push(`/book/${pkg.id}/done/${result.receipt.id}?c=${secret}`);
    } catch {
      setMessage('Payment could not be completed. Try again.');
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
                <span>SECURE CHECKOUT</span>
              </div>
              <span className="badge">CARD</span>
            </div>
            <h1 id="wizard-heading" tabIndex={-1}>Pay Mini Splash</h1>
            <p>{pkg.name}, {formatPartyDate(date)}</p>
            <div className="gateway-amount">
              <span>Amount due now</span>
              <strong>{formatQar(lockedTotal)}</strong>
            </div>
            <div className="gateway-method">
              <Icon name="card" />
              <div><strong>Card payment</strong><br /><small>Invoice issued on success</small></div>
            </div>
            <p className="muted">{DEMO_GATEWAY_NOTE}</p>
            {message ? <p id="booking-error" className="error" role="alert" tabIndex={-1}>{message}</p> : null}
            <button className="button dark wide" type="button" onClick={approve} disabled={pending}>
              Pay {formatQar(lockedTotal)}
            </button>
            <div className="gateway-actions">
              <button className="link-button" type="button" onClick={back}>Back to checkout</button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main id="main-content" tabIndex={-1} className="booking">
      <div className="wrap">
        <a className="crumb" href="/#packages"><Icon name="back" /> All packages</a>
        <div className="booking-title">
          <h1 id="wizard-heading" tabIndex={-1}>{STEP_HEADING[step]}</h1>
          {date && step !== 'date' ? <p>{formatPartyDate(date)}</p> : null}
        </div>
        <ol className="wizard-progress" aria-label="Booking steps">
          {STEP_LABEL.map((label, index) => {
            const current = WIZARD_STEPS[index] === step;
            const complete = index < WIZARD_STEPS.indexOf(step);
            return (
              <li key={label} aria-current={current ? 'step' : undefined} className={complete ? 'complete' : undefined}>
                <button type="button" onClick={()=>goToStep(WIZARD_STEPS[index]!)}><span>{index + 1}</span>{label}</button>
              </li>
            );
          })}
        </ol>
        <form id="booking-form" className="booking-grid" noValidate onSubmit={continueWizard}>
          <section className="panel wizard-panel">
            {step === 'date' ? (
              <MonthCalendar
                state={state}
                month={month}
                selected={date}
                onMonth={setMonth}
                onSelect={(next) => {
                  setDate(next);
                  setMessage('');
                }}
              />
            ) : null}
            {step==='items'&&date?<><div className="package-picker" aria-label="Choose a package">{state.packages.filter(item=>!item.hidden).map(item=><button type="button" key={item.id} className="package-choice" aria-pressed={pkg.id===item.id} disabled={bookingQuote(item,state,{},date).errors.some(error=>error.includes('unavailable for your date'))} onClick={()=>switchPackage(item)}><img src={packageCover(item.art, item.coverItem ? state.itemImages?.[item.coverItem] : undefined)} alt=""/><small>{item.id==='custom'?'Custom package':`Package ${Number(item.no)}`}</small><b>{item.name}</b><PackagePrice packageInfo={item} />{bookingQuote(item,state,{},date).errors.some(error=>error.includes('unavailable for your date')) && <span className="booking-stock-badge">Unavailable on this date</span>}</button>)}</div><h2>{pkg.name}</h2>{pkg.age?<p className="package-age">Ages {pkg.age}</p>:null}<ItemsStep pkg={pkg} state={state} date={date} draft={draft} onDraft={setDraft}/></>:null}
            {step === 'addons' && date ? <AddonsStep pkg={pkg} state={state} date={date} draft={draft} onDraft={setDraft} /> : null}
            {step === 'details' ? (
              <DetailsStep draft={draft} settings={state.custom} errors={fieldErrors} onDraft={patchDraft} />
            ) : null}
            {step === 'checkout' && quoted && date ? (
              <CheckoutStep pkg={pkg} state={state} date={date} draft={draft} lines={quoted.lines} total={quoted.total} onDraft={setDraft} />
            ) : null}
            {message ? <p id="booking-error" className="error" role="alert" tabIndex={-1}>{message}</p> : null}
          </section>
          <div className="booking-dock">
            <div className="booking-dock-inner">
              <div className="booking-running-total" role="status" aria-live="polite" aria-atomic="true">
                <span>Estimated total</span>
                <strong>{formatQar(runningTotal)}</strong>
                {!quoted?.delivery && <small>Before delivery</small>}
              </div>
              <div className="booking-dock-actions">
                {step !== 'date' && (
                  <button className="button light booking-dock-back" type="button" aria-label="Back" onClick={back}>
                    <Icon name="back" /><span>Back</span>
                  </button>
                )}
                <button className="button dark booking-dock-next" type="submit" aria-label={STEP_ACTION[step]} disabled={step === 'date' && !date}>
                  <span className="booking-action-full">{STEP_ACTION[step]}</span>
                  <span className="booking-action-compact">{step === 'checkout' ? 'Pay now' : step === 'details' ? 'Review' : 'Continue'}</span>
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
}: {
  state: AppState;
  month: { year: number; month: number };
  selected: string | null;
  onMonth: (next: { year: number; month: number }) => void;
  onSelect: (date: string) => void;
}) {
  const start = new Date(Date.UTC(month.year, month.month, 1));
  const days = new Date(Date.UTC(month.year, month.month + 1, 0)).getUTCDate();
  const currentKey = monthOf().year * 12 + monthOf().month;
  const visibleKey = month.year * 12 + month.month;
  const title = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(start);
  return (
    <div className="calendar">
      <div className="calendar-head">
        <button type="button" aria-label="Previous month" disabled={visibleKey <= currentKey} onClick={() => onMonth(shiftMonth(month, -1))}>
          <Icon name="previous" />
        </button>
        <strong>{title}</strong>
        <button type="button" aria-label="Next month" onClick={() => onMonth(shiftMonth(month, 1))}>
          <Icon name="next" />
        </button>
      </div>
      <div className="calendar-grid">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => <span className="day-name" key={day}>{day}</span>)}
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
              aria-label={`${formatPartyDate(value)}, ${status}`}
              aria-pressed={value === selected}
              disabled={!open}
              onClick={() => onSelect(value)}
            >
              {day}
              {open ? <i className="day-dot" aria-hidden="true" /> : null}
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
}: {
  pkg: PartyPackage;
  state: AppState;
  date: string;
  draft: WizardDraft;
  onDraft: (draft: WizardDraft) => void;
}) {
  return (
    <>
      {packageBenefits(pkg).length > 0 ? (
        <section className="included">
          <h3>Included with your package</h3>
          <ul>
            {packageBenefits(pkg).map((feature) => (
              <li key={feature}><Icon name="check" />{feature}</li>
            ))}
          </ul>
        </section>
      ) : null}
      {pkg.fixed.length ? (
        <section className="package-lineup" aria-labelledby="package-lineup-heading">
          <h3 id="package-lineup-heading">In this package</h3>
          <div className="line-items product-list">
            {pkg.fixed.map((item) => {
              const src = productSrc(item, state.itemImages);
              if (!src) return <span className="pill" key={item}>{item}</span>;
              return (
                <figure key={item}>
                  <img src={src} alt="" />
                  <figcaption>{item}</figcaption>
                </figure>
              );
            })}
          </div>
        </section>
      ) : null}
      {itemGroups(pkg, state.custom).map((group) => (
        <ChoiceGroup key={group.id} group={group} state={state} date={date} draft={draft} onDraft={onDraft} />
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
}: {
  pkg: PartyPackage;
  state: AppState;
  date: string;
  draft: WizardDraft;
  onDraft: (draft: WizardDraft) => void;
}) {
  const menu = addonMenu(pkg, state, draft, date);
  const gamesReady = openGameCount(state, date) >= GAMES_BUNDLE.min;
  const all = [...menu.featured, ...menu.rest];
  const selected = all.filter(item => Number(single(draft, addonField(item.name))) > 0);
  const unselected = (item: Addon) => !Number(single(draft, addonField(item.name)));
  const remaining = all.filter(unselected);
  const recommended = remaining.slice(0, 4);
  const other = remaining.slice(4);
  return (
    <>
      {recommended.length > 0 && (
        <>
          <h3 className="wizard-subtitle">Recommended add-ons</h3>
          <div className="addon-grid">
            {recommended.map((item) => <AddonCard key={item.name} images={state.itemImages} item={item} draft={draft} onDraft={onDraft} />)}
          </div>
        </>
      )}
      {!all.length && <p className="notice">No additional items are available for this date.</p>}
      {selected.length ? <section className="selected-addons" aria-label="Added to your party"><h3 className="wizard-subtitle">Added to your party</h3><div className="selected-addon-list">{selected.map(item=><AddonCard key={item.name} images={state.itemImages} item={item} draft={draft} onDraft={onDraft}/>)}</div></section> : null}
      {pkg.id === 'custom' ? (
        <>
          <fieldset className="choices">
            <legend>Games bundle, {formatQar(state.custom.games)}</legend>
            <label className="choice">
              <input
                type="checkbox"
                name="games"
                checked={Object.hasOwn(draft, 'games')}
                disabled={!gamesReady}
                onChange={(event) => onDraft(event.target.checked ? { ...draft, games: ['yes'] } : omit(draft, 'games'))}
              />
              {gamesReady ? 'Add the games bundle' : 'Fewer than five games available on this date'}
            </label>
          </fieldset>
          {Object.hasOwn(draft, 'games') && gamesReady ? (
            <ChoiceGroup
              group={{ id: 'games', name: 'Games', min: GAMES_BUNDLE.min, max: GAMES_BUNDLE.max, options: GAMES }}
              state={state}
              date={date}
              draft={draft}
              onDraft={onDraft}
            />
          ) : null}
          {state.custom.seating.length ? <ChoiceGroup
            group={customChoiceGroups(state.custom)[2]}
            state={state}
            date={date}
            draft={draft}
            onDraft={onDraft}
          /> : null}
          <label className="field addon-field">
            Extra chairs, {formatQar(state.custom.chair)} each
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
          Chairs
          <ThemedSelect
            name={addonField(menu.seating[0]?.name ?? '10 kids')}
            label="Chairs"
            placeholder="Select a quantity"
            value={single(draft, addonField(menu.seating[0]?.name ?? '10 kids'))}
            onChange={(event) => onDraft(withSingle(draft, addonField(menu.seating[0]?.name ?? '10 kids'), event.target.value))}
          >
            <option value="">None</option>
            {menu.seating.map((item) => (
              <option key={item.name} value={item.name}>
                <span>{chairOptionLabel(item.name)}</span>
                <span className="option-side">{formatQar(item.price)}</span>
              </option>
            ))}
          </ThemedSelect>
        </label>
      ) : null}
      {other.length ? (
        <details className="all-addons">
          <summary>More add-ons ({other.length})</summary>
          <div className="addon-grid">
            {other.map((item) => <AddonCard key={item.name} images={state.itemImages} item={item} draft={draft} onDraft={onDraft} />)}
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
}: {
  draft: WizardDraft;
  settings: CustomMenu;
  errors?: Partial<Record<DetailField, string>>;
  onDraft: (draft: WizardDraft, cleared?: DetailField | DetailField[]) => void;
}) {
  return (
    <div className="details-sections">
      <section className="detail-block" aria-labelledby="customer-details-heading">
        <h3 id="customer-details-heading">Customer details</h3>
        <div className="field-grid detail-fields">
          <label className={`field full${errors.name ? ' is-invalid' : ''}`}>
            Full name
            <input
              name="name"
              data-field="name"
              maxLength={100}
              autoComplete="name"
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={errors.name ? 'error-name' : undefined}
              value={single(draft, 'name')}
              onChange={(event) => onDraft(withSingle(draft, 'name', event.target.value), 'name')}
            />
            {errors.name ? <span id="error-name" className="field-error" role="alert">{errors.name}</span> : null}
          </label>
          <label className={`field full${errors.tel ? ' is-invalid' : ''}`}>
            Phone number
            <span className={`phone-field${errors.tel ? ' is-invalid' : ''}`}>
              <span className="dial-code" aria-hidden="true">
                <svg className="dial-flag" viewBox="0 0 30 20" focusable="false"><rect width="30" height="20" fill="#8A1538"/><path fill="#fff" d="M0 0h10l2.4 2-2.4 2 2.4 2-2.4 2 2.4 2-2.4 2 2.4 2-2.4 2 2.4 2-2.4 2H0z"/></svg>
                <span>+974</span>
              </span>
              <input
                name="tel"
                data-field="tel"
                type="tel"
                inputMode="numeric"
                maxLength={8}
                autoComplete="tel-national"
                placeholder="8-digit mobile number"
                aria-invalid={errors.tel ? true : undefined}
                aria-describedby={errors.tel ? 'error-tel' : undefined}
                value={single(draft, 'tel')}
                onChange={(event) => onDraft(withSingle(draft, 'tel', qatarPhone(event.target.value).replace(/\D/g, '').slice(0, 8)), 'tel')}
              />
            </span>
            {errors.tel ? <span id="error-tel" className="field-error" role="alert">{errors.tel}</span> : null}
          </label>
          <label className={`field full${errors.email ? ' is-invalid' : ''}`}>
            Email (optional)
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
            {errors.email ? <span id="error-email" className="field-error" role="alert">{errors.email}</span> : null}
          </label>
        </div>
      </section>
      <section className="detail-block" aria-labelledby="delivery-details-heading">
        <h3 id="delivery-details-heading">Delivery details</h3>
        <p className="muted delivery-fee-note">Delivery is {formatQar(settings.inside)}{settings.outside !== settings.inside ? `. Outside Doha is ${formatQar(settings.outside)}` : ''}.</p>
        <div className="field-grid detail-fields">
          <div className={`field full${errors.area ? ' is-invalid' : ''}`}>
            <span className="field-label" id="delivery-area-label">Delivery area</span>
            <ThemedSelect
              name="area"
              label="Delivery area"
              placeholder="Search or choose an area"
              searchable
              emptyFallback={{ value: 'Outside Doha', label: 'Outside Doha' }}
              invalid={Boolean(errors.area)}
              describedBy={errors.area ? 'error-area' : undefined}
              value={single(draft, 'area')}
              onChange={(event) => onDraft(withSingle(draft, 'area', event.target.value), 'area')}
            >
              <option value=""></option>
              {deliveryChoices(settings).map(({ zone, label, fee, areas }) => (
                <optgroup key={zone} label={`${label} · ${formatQar(fee)} delivery`}>
                  {areas.map((area) => <option key={area} value={area}>{area}</option>)}
                </optgroup>
              ))}
            </ThemedSelect>
            {errors.area ? <span id="error-area" className="field-error" role="alert">{errors.area}</span> : null}
          </div>
          <fieldset className="address-plate full">
            <legend>Delivery address</legend>
            <p>Use the numbers on your blue address plate.</p>
            <div className="plate-grid">
              {([['house', 'Building No.', 'رقم المبنى'], ['zone', 'Zone', 'منطقة'], ['location', 'Street', 'شارع']] as const).map(([key, label, arabic]) => (
                <label className={`plate-field${errors[key] ? ' is-invalid' : ''}`} key={key}>
                  {label}
                  <span lang="ar" dir="rtl">{arabic}</span>
                  <input
                    name={key}
                    data-field={key}
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="0"
                    aria-invalid={errors[key] ? true : undefined}
                    aria-describedby={errors[key] ? `error-${key}` : undefined}
                    value={single(draft, key)}
                    onChange={(event) => onDraft(withSingle(draft, key, englishDigits(event.target.value).replace(/[^0-9]/g, '')), key)}
                  />
                  {errors[key] ? <span id={`error-${key}`} className="field-error" role="alert">{errors[key]}</span> : null}
                </label>
              ))}
            </div>
          </fieldset>
          <div className={errors.pin ? 'is-invalid' : undefined}>
            <DeliveryPin value={single(draft, 'pin')} onChange={(value) => onDraft(withSingle(draft, 'pin', value), 'pin')} />
            {errors.pin ? <span id="error-pin" className="field-error" role="alert">{errors.pin}</span> : null}
          </div>
          <label className="field full">
            Party notes (optional)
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
}: {
  group: ItemGroup;
  state: AppState;
  date: string;
  draft: WizardDraft;
  onDraft: (draft: WizardDraft) => void;
}) {
  const key = `opt-${group.id}`;
  const selected = draft[key] ?? [];
  const full = Number.isFinite(group.max) && selected.length >= group.max;
  const hint = group.min === group.max ? `Pick ${group.min}` : group.min === 0 ? `Optional, pick up to ${group.max}` : Number.isFinite(group.max) ? `Pick ${group.min}–${group.max}` : `Pick at least ${group.min}`;
  return (
    <fieldset className="choices">
      <legend>{group.item ? `${group.item}: ` : ''}{group.name} <small>{hint}</small></legend>
      <div className="choice-grid">
        {group.min === 0 && group.max === 1 ? (
          <label className="choice">
            <input
              type="radio"
              name={key}
              checked={selected.filter(Boolean).length === 0}
              onChange={() => onDraft(omit(draft, key))}
            />
            <span>None</span>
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
            <label className={src ? 'choice photo-choice' : 'choice'} key={choice.name}>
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
                  {chairOptionLabel(choice.name)}
                  {choice.price === null ? '' : `, ${formatQar(choice.price)}`}
                  {unavailable && <span className="booking-stock-badge">Unavailable on this date</span>}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function offerDetail(item: Addon): string {
  const base = item.hourly ? hourlyQuote(item, 1) : null;
  if (base) return 'from ' + base.hoursLabel;
  return item.unit ?? '';
}

export function addAddon(draft: WizardDraft, item: Addon): WizardDraft {
  const field = addonField(item.name);
  const current = single(draft, field);
  const quantity = Number(current);
  const next = Number.isInteger(quantity) && quantity >= 1 ? current : '1';
  return { ...withSingle(draft, field, next), termsAccepted: [] };
}

function AddonCard({ item, draft, onDraft, images }: { item: Addon; draft: WizardDraft; onDraft: (draft: WizardDraft) => void; images?: AppState["itemImages"] }) {
  const field = addonField(item.name);
  const value = Number(single(draft, field));
  const selected = Number.isInteger(value) && value >= 1;
  const src = productSrc(item.name, images);
  const detail = offerDetail(item);
  const picture = src ? <img src={src} alt="" /> : <span className="addon-fallback"><Icon name="drop" /></span>;
  if (!selected) return (
    <button type="button" className="quick-addon addon-offer" onClick={() => onDraft(addAddon(draft, item))}>
      {picture}
      <b>{item.label || item.name}</b>
      <span className="addon-price">{formatQar(item.price)}</span>
      {detail ? <span className="addon-meta">{detail}</span> : null}
      <small className="addon-cta"><Icon name="plus" /> Add to party</small>
    </button>
  );
  const quoted = item.hourly ? hourlyQuote(item, value) : null;
  const cap = item.max ?? 1;
  const stepped = Boolean(item.hourly) || cap > 1;
  const lessLabel = item.hourly ? 'Fewer hours' : 'Fewer';
  const moreLabel = item.hourly ? 'More hours' : 'More';
  const amount = quoted ? quoted.amount : item.price * value;
  const countLabel = quoted ? quoted.hoursLabel : String(value);
  return (
    <div className={`added-addon-row${stepped ? ' is-stepped' : ''}`}>
      {src ? <img className="addon-thumb" src={src} alt="" /> : <span className="addon-fallback addon-thumb"><Icon name="drop" /></span>}
      <div className="addon-row-main">
        <div className="addon-row-top">
          <b>{item.label || item.name}</b>
          <button type="button" className="remove-addon" aria-label={`Remove ${item.label || item.name}`} onClick={() => onDraft({ ...withSingle(draft, field, ''), termsAccepted: [] })}>Remove</button>
        </div>
        {stepped ? (
          <div className="face-hours">
            <button type="button" disabled={value <= 1} aria-label={lessLabel} onClick={() => onDraft(withSingle(draft, field, String(value - 1)))}>−</button>
            <strong aria-live="polite">{countLabel}</strong>
            <button type="button" disabled={value >= cap} aria-label={moreLabel} onClick={() => onDraft(withSingle(draft, field, String(value + 1)))}>+</button>
            <span className="addon-row-price-line">
              <span className="addon-row-price">{formatQar(amount)}</span>
              {!quoted && item.unit ? <small>{item.unit}</small> : null}
            </span>
          </div>
        ) : (
          <div className="addon-row-price-line">
            <span className="addon-row-price">{formatQar(item.price)}</span>
            {item.unit ? <small>{item.unit}</small> : null}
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
}: {
  pkg: PartyPackage;
  state: AppState;
  date: string;
  draft: WizardDraft;
  lines: QuoteLine[];
  total: number;
  onDraft: (draft: WizardDraft) => void;
}) {
  const menu = addonMenu(pkg, state, draft, date);
  const extras = [...menu.featured, ...menu.rest];
  const chosen = extras.filter((item) => Number(single(draft, addonField(item.name))) > 0);
  const offers = extras.filter((item) => !Number(single(draft, addonField(item.name)))).slice(0, 4);
  const packageLabel = pkg.id === 'custom' || !pkg.no ? 'Custom package' : `Package ${Number(pkg.no)}`;
  const phone = single(draft, 'tel');
  const address = `Building ${single(draft, 'house')}, Zone ${single(draft, 'zone')}, Street ${single(draft, 'location')}, ${single(draft, 'area')}`;
  return (
    <>
      <div className="review-details">
        <div className="review-package">
          <img className="review-cover" src={packageCover(pkg.art, pkg.coverItem ? state.itemImages?.[pkg.coverItem] : undefined)} alt="" />
          <div>
            <small>{packageLabel}</small>
            <b>{pkg.name}</b>
          </div>
        </div>
        <div className="review-date">
          <span className="review-date-label">Delivery date</span>
          <strong>{formatPartyDate(date)}</strong>
        </div>
      </div>
      <QuoteLines lines={lines} total={total} />
      {chosen.length ? <div className="selected-addon-list">{chosen.map((item) => <AddonCard key={item.name} images={state.itemImages} item={item} draft={draft} onDraft={onDraft} />)}</div> : null}
      <div className="last-extras">
        <h3>Optional add-ons</h3>
        <div className="quick-extras">
          {offers.map((item) => {
            const src = productSrc(item.name, state.itemImages);
            const detail = offerDetail(item);
            return (
              <button type="button" className="quick-addon" key={item.name} onClick={() => onDraft(addAddon(draft, item))}>
                {src ? <img src={src} alt="" /> : <span className="addon-fallback"><Icon name="drop" /></span>}
                <b>{item.label || item.name}</b>
                <span className="addon-price">{formatQar(item.price)}</span>
                {detail ? <span className="addon-meta">{detail}</span> : null}
                <small className="addon-cta"><Icon name="plus" /> Add to booking</small>
              </button>
            );
          })}
        </div>
      </div>
      <details className="review-customer">
        <summary>Customer and delivery details</summary>
        <dl className="review-customer-list">
          <div><dt>Name</dt><dd>{single(draft, 'name')}</dd></div>
          <div><dt>Phone</dt><dd>+974 {phone}</dd></div>
          <div><dt>Address</dt><dd>{address}</dd></div>
          <div><dt>Delivery date</dt><dd>{formatPartyDate(date)}</dd></div>
        </dl>
      </details>
      <div className="booking-terms"><label><input type="checkbox" checked={single(draft, 'termsAccepted') === 'yes'} onChange={(event) => onDraft({ ...draft, termsAccepted: [event.target.checked ? 'yes' : ''], policyVersion: [POLICY_VERSION] })} /><span>Check the following box to confirm you have read, understood and agree to the <a href="/policy" target="_blank" rel="noopener noreferrer">customer policy</a>.</span></label></div>
    </>
  );
}

function QuoteLines({ lines, total }: { lines: QuoteLine[]; total: number }) {
  return (
    <div aria-live="polite">
      {lines.map((line, index) => (
        <div className="summary-row" key={`${line.name}-${index}`}>
          <span>{line.name}</span>
          <b>{formatQar(line.amount ?? 0)}</b>
        </div>
      ))}
      <div className="summary-row total">
        <span>Estimated total</span>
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
  if (images && Object.hasOwn(images, name)) return images[name];
  if (name === 'Bubble Liquid' || name === 'Foam Liquid') return '/assets/bubble-foam-liquid.png';
  if(name==='Water Filter') return '/assets/water-filter.svg';
  if (/^\d+ kids$/i.test(name) || name === 'Chair Only' || name === 'Table Only') return '/assets/table-6-chairs.png';
  const slug = name.toLowerCase().replace(/\s*\([^)]*\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return PHOTOS.has(slug) ? `/assets/${slug}.png` : null;
}

function shiftMonth(current: { year: number; month: number }, delta: number): { year: number; month: number } {
  const next = new Date(Date.UTC(current.year, current.month + delta, 1));
  return { year: next.getUTCFullYear(), month: next.getUTCMonth() };
}

function isoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
