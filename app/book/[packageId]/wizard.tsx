'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { Addon, CustomMenu, PartyPackage } from '../../../lib/catalog';
import { GAMES } from '../../../lib/catalog';
import { placeBooking } from '../actions';
import {
  addonField,
  addonMenu,
  availability,
  bookingQuote,
  deliveryChoices,
  GAMES_BUNDLE,
  itemOpenOn,
  openGameCount,
  type AppState,
  type QuoteLine,
} from '../../../lib/domain';
import { packageCover } from '../../../lib/landing';
import {
  advanceWizard,
  DEMO_CHECKOUT_NOTICE,
  DEMO_GATEWAY_NOTE,
  DECLINE_COPY,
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
} from '../../../lib/booking/wizard';
import { Icon } from '../../icons';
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

export function BookingWizard({ pkg, state }: { pkg: PartyPackage; state: AppState }) {
  const router = useRouter();
  const idRef = useRef<string | null>(null);
  const busy = useRef(false);
  const [step, setStep] = useState<WizardStep>('date');
  const [date, setDate] = useState<string | null>(null);
  const [month, setMonth] = useState(() => monthOf());
  const [draft, setDraft] = useState<WizardDraft>({});
  const [message, setMessage] = useState('');
  const [gateway, setGateway] = useState(false);
  const [lockedTotal, setLockedTotal] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const quoted = date ? bookingQuote(pkg, state, draft, date) : null;

  useEffect(() => {
    document.getElementById('wizard-heading')?.focus();
    window.scrollTo(0, 0);
  }, [step, gateway]);

  useEffect(() => {
    if (!message) return;
    document.getElementById('booking-error')?.focus();
  }, [message]);

  function back() {
    setMessage('');
    if (gateway) {
      setGateway(false);
      return;
    }
    const index = WIZARD_STEPS.indexOf(step);
    if (index > 0) setStep(WIZARD_STEPS[index - 1] ?? 'date');
  }

  function continueWizard(event: FormEvent) {
    event.preventDefault();
    const result = advanceWizard({ step, date, draft, pkg, state });
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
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
      router.push(`/book/${pkg.id}/done/${result.receipt.id}`);
    } catch {
      setMessage('The booking could not be saved. Try the sample card again.');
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
                <b className="gateway-wordmark">SADAD</b>
                <span>PAYMENT PORTAL DEMO</span>
              </div>
              <span className="badge">TEST MODE</span>
            </div>
            <h1 id="wizard-heading" tabIndex={-1}>Pay Mini Splash</h1>
            <p>{pkg.name} · {formatPartyDate(date)}</p>
            <div className="gateway-amount">
              <span>Total in Qatari riyals</span>
              <strong>{formatQar(lockedTotal)}</strong>
            </div>
            <div className="gateway-method">
              <Icon name="card" />
              <div><strong>Sample card</strong><br /><small>Demo method · •••• 4242</small></div>
            </div>
            <p className="muted">{DEMO_GATEWAY_NOTE}</p>
            {message ? <p id="booking-error" className="error" role="alert" tabIndex={-1}>{message}</p> : null}
            <button className="button dark wide" type="button" onClick={approve} disabled={pending}>
              Simulate payment · {formatQar(lockedTotal)}
            </button>
            <div className="gateway-actions">
              <button className="link-button" type="button" onClick={back}>Back to checkout</button>
              <button className="link-button" type="button" onClick={() => setMessage(DECLINE_COPY)}>Simulate decline</button>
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
          {date && step !== 'date' ? <p>{formatPartyDate(date)} · Qatar time</p> : null}
        </div>
        <ol className="wizard-progress" aria-label="Booking steps">
          {STEP_LABEL.map((label, index) => {
            const current = WIZARD_STEPS[index] === step;
            const complete = index < WIZARD_STEPS.indexOf(step);
            return (
              <li key={label} aria-current={current ? 'step' : undefined} className={complete ? 'complete' : undefined}>
                <span>{index + 1}</span>
                {label}
              </li>
            );
          })}
        </ol>
        <form id="booking-form" className="booking-grid" onSubmit={continueWizard}>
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
            {step === 'items' && date ? <ItemsStep pkg={pkg} state={state} date={date} draft={draft} onDraft={setDraft} /> : null}
            {step === 'addons' && date ? <AddonsStep pkg={pkg} state={state} date={date} draft={draft} onDraft={setDraft} /> : null}
            {step === 'details' ? (
              <DetailsStep draft={draft} settings={state.custom} onDraft={setDraft} />
            ) : null}
            {step === 'checkout' && quoted ? (
              <>
                <div className="review-details">
                  <b>{single(draft, 'name')}</b>
                  <span>{single(draft, 'tel')}</span>
                  <span>{single(draft, 'location')} · {single(draft, 'area')}</span>
                </div>
                <QuoteLines lines={quoted.lines} total={quoted.total} />
                <p className="notice">{DEMO_CHECKOUT_NOTICE}</p>
              </>
            ) : null}
            {message ? <p id="booking-error" className="error" role="alert" tabIndex={-1}>{message}</p> : null}
            <div className="wizard-actions">
              {step !== 'date' ? (
                <button className="button light" type="button" onClick={back}><Icon name="back" /> Back</button>
              ) : null}
              <button className="button dark" type="submit" disabled={step === 'date' && !date}>
                {STEP_ACTION[step]} <Icon name="arrow" />
              </button>
            </div>
          </section>
          <aside className="panel summary" aria-label="Booking summary">
            <h2>Booking summary</h2>
            <p className="muted">{date ? formatPartyDate(date) : 'Choose a date to start'}</p>
            <div className="card-picture"><img src={packageCover(pkg.art)} alt="" /></div>
            <p><b>{pkg.name}</b></p>
            {quoted ? <QuoteLines lines={quoted.lines} total={quoted.total} /> : null}
          </aside>
        </form>
      </div>
    </main>
  );
}

function MonthCalendar({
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
              aria-label={`${formatPartyDate(value)} · ${status}`}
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
      <p className="muted">Available dates can be booked. Other dates are closed or already full.</p>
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
      {pkg.id !== 'custom' ? (
        <p className="muted">Ages {pkg.age}. Includes floor mat, artificial grass, fencing, small towels and a female supervisor.</p>
      ) : null}
      {pkg.fixed.length ? (
        <div className="line-items product-list">
          {pkg.fixed.map((item) => {
            const src = productSrc(item);
            if (!src) return <span className="pill" key={item}>{item}</span>;
            return (
              <figure key={item}>
                <img src={src} alt="" />
                <figcaption>{item}</figcaption>
              </figure>
            );
          })}
        </div>
      ) : null}
      {itemGroups(pkg, state.custom).map((group) => (
        <ChoiceGroup key={group.id} group={group} state={state} date={date} draft={draft} onDraft={onDraft} />
      ))}
    </>
  );
}

function AddonsStep({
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
  const restOpen = menu.rest.some((item) => Number(single(draft, addonField(item.name))) > 0);
  return (
    <>
      {menu.featured.length ? (
        <>
          <h3 className="wizard-subtitle">Recommended add-ons</h3>
          <div className="addon-grid">
            {menu.featured.map((item) => <AddonCard key={item.name} item={item} draft={draft} onDraft={onDraft} />)}
          </div>
        </>
      ) : <p className="notice">No additional items are available for this date.</p>}
      {pkg.id === 'custom' ? (
        <>
          <fieldset className="choices">
            <legend>Games bundle · {formatQar(state.custom.games)}</legend>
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
          <ChoiceGroup
            group={{ id: 'seating', name: 'Tables and chairs', min: 0, max: 1, options: state.custom.seating }}
            state={state}
            date={date}
            draft={draft}
            onDraft={onDraft}
          />
          <label className="field addon-field">
            Extra chairs · {formatQar(state.custom.chair)} each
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
          Tables & chairs set
          <select
            name={addonField(menu.seating[0]?.name ?? '10 kids')}
            value={single(draft, addonField(menu.seating[0]?.name ?? '10 kids'))}
            onChange={(event) => onDraft(withSingle(draft, addonField(menu.seating[0]?.name ?? '10 kids'), event.target.value))}
          >
            <option value="">No extra seating set</option>
            {menu.seating.map((item) => (
              <option key={item.name} value={item.name}>{item.name} · {formatQar(item.price)}</option>
            ))}
          </select>
        </label>
      ) : null}
      {menu.rest.length ? (
        <details className="all-addons" open={restOpen || undefined}>
          <summary>All available add-ons ({menu.rest.length})</summary>
          <div className="addon-grid">
            {menu.rest.map((item) => <AddonCard key={item.name} item={item} draft={draft} onDraft={onDraft} />)}
          </div>
        </details>
      ) : null}
    </>
  );
}

function DetailsStep({
  draft,
  settings,
  onDraft,
}: {
  draft: WizardDraft;
  settings: CustomMenu;
  onDraft: (draft: WizardDraft) => void;
}) {
  return (
    <div className="field-grid">
      <label className="field">
        Full name
        <input name="name" maxLength={100} autoComplete="name" value={single(draft, 'name')} onChange={(event) => onDraft(withSingle(draft, 'name', event.target.value))} />
      </label>
      <label className="field">
        Phone number
        <input name="tel" type="tel" maxLength={100} autoComplete="tel" value={single(draft, 'tel')} onChange={(event) => onDraft(withSingle(draft, 'tel', event.target.value))} />
      </label>
      <label className="field">
        Email (optional)
        <input name="email" type="email" maxLength={100} autoComplete="email" value={single(draft, 'email')} onChange={(event) => onDraft(withSingle(draft, 'email', event.target.value))} />
      </label>
      <label className="field">
        Delivery area
        <select name="area" value={single(draft, 'area')} onChange={(event) => onDraft(withSingle(draft, 'area', event.target.value))}>
          <option value="">Choose an area</option>
          {deliveryChoices(settings).map((zone) => (
            <optgroup key={zone.zone} label={`${zone.label} · ${formatQar(zone.fee)}`}>
              {zone.areas.map((area) => <option key={area} value={area}>{area}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      <div className="full">
        <label className="field">
          Venue or street address
          <input name="location" maxLength={180} value={single(draft, 'location')} onChange={(event) => onDraft(withSingle(draft, 'location', event.target.value))} />
        </label>
      </div>
      <DeliveryPin value={single(draft, 'pin')} onChange={(value) => onDraft(withSingle(draft, 'pin', value))} />
      <label className="field full">
        Party notes (optional)
        <textarea name="notes" maxLength={600} value={single(draft, 'notes')} onChange={(event) => onDraft(withSingle(draft, 'notes', event.target.value))} />
      </label>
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
  const hint = group.min === group.max ? `Pick ${group.min}` : group.max === 1 ? 'Optional · Pick one' : `Pick at least ${group.min}`;
  return (
    <fieldset className="choices">
      <legend>{group.item ? `${group.item} · ` : ''}{group.name} <small>· {hint}</small></legend>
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
          const unavailable = !itemOpenOn(state, date, choice.name);
          const checked = selected.includes(choice.name);
          const radio = group.max === 1;
          const src = productSrc(choice.name);
          return (
            <label className={src ? 'choice photo-choice' : 'choice'} key={choice.name}>
              {src ? <img src={src} alt="" /> : null}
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
                  {choice.name}
                  {choice.price === null ? '' : ` · ${formatQar(choice.price)}`}
                  {unavailable ? ' · Unavailable' : ''}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function AddonCard({ item, draft, onDraft }: { item: Addon; draft: WizardDraft; onDraft: (draft: WizardDraft) => void }) {
  const field = addonField(item.name);
  const value = Number(single(draft, field) || 0);
  const src = productSrc(item.name);
  return (
    <label className="addon-card">
      {src ? <img src={src} alt="" /> : null}
      <b>{item.label || item.name}</b>
      <span>{formatQar(item.price)}</span>
      {item.unit ? <small>{item.unit}</small> : null}
      {item.name === 'Face Painting' ? (
        <select name={field} value={String(value)} onChange={(event) => onDraft(withSingle(draft, field, event.target.value === '0' ? '' : event.target.value))}>
          <option value="0">Skip face painting</option>
          {Array.from({ length: item.max ?? 0 }, (_, index) => (
            <option key={index + 1} value={String(index + 1)}>
              {index + 2} hours · {formatQar(item.price + 50 * index)}
            </option>
          ))}
        </select>
      ) : null}
      {item.name !== 'Face Painting' && item.max ? (
        <span className="addon-select">
          Quantity
          <input
            type="number"
            name={field}
            min={0}
            max={item.max}
            step={1}
            value={value}
            onChange={(event) => onDraft(withSingle(draft, field, event.target.value === '0' ? '' : event.target.value))}
          />
        </span>
      ) : null}
      {item.name !== 'Face Painting' && !item.max ? (
        <span className="addon-select">
          <input
            type="checkbox"
            name={field}
            value="1"
            checked={value > 0}
            onChange={(event) => onDraft(withSingle(draft, field, event.target.checked ? '1' : ''))}
          />
          Add to party
        </span>
      ) : null}
    </label>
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
      { id: 'basics', name: 'Party inflatables', min: 2, max: Number.POSITIVE_INFINITY, options: custom.basics },
      { id: 'features', name: 'Feature inflatables', min: 1, max: Number.POSITIVE_INFINITY, options: custom.features },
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

function productSrc(name: string): string | null {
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
