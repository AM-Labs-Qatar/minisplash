import { Icon } from '../../../../../components/ui/icons';
import { requireOperationsStaff } from '../../../../../lib/operations/access';
import { assignedTo } from '../../../../../lib/staff/roles';
import { BookingAssignment } from '../../assignment-fields';

import { randomUUID } from 'node:crypto';
import { notFound } from 'next/navigation';
import { isInsuranceLine, today } from '../../../../../lib/domain/booking';
import { formatQatarDateTime, formatQatarTime } from '../../../../../lib/domain/qatar-time';
import { emptyOperations, invoiceBalance, money } from '../../../../../lib/operations/model';
import { staffDate } from '../../../../../lib/staff/desk';
import { OperationForm } from '../../operation-form';
import { bookingFilters, bookingQuery, bookingRow, visibleBookings, type BookingFilters } from '../booking-list';
import { bookingPhotoId, onsiteLabels, onsiteSteps, type BookingEvidence } from '../../../../../lib/operations/evidence';
import { SearchableItems } from '../../item-search';
import { PhotoField } from '../../photo-field';
import { BookingLocation } from './booking-location';
import { PhotoRemarkFields } from './photo-remark-fields';
import { ReturnReport } from './return-report';
import { ReturnCounts } from './return-counts';
import { BookingPhotoGallery } from './photo-gallery';
import { ScheduleFields } from './schedule-fields';
import { PackingProgress } from './packing-progress';
import { PackingChecklist } from './packing-checklist';
import { BookingSections } from './booking-sections';
import { bookingNextAction } from '../next-action';
import { StatusChip } from '../status-chip';

function customerSelectionGroups(selections: string[]) {
  const groups = new Map<string, string[]>();
  const addons: string[] = [];
  for (const selection of selections) {
    const separator = selection.indexOf(': ');
    const label = separator < 0 ? 'Items' : selection.slice(0, separator);
    const value = separator < 0 ? selection : selection.slice(separator + 2);
    if (label === 'Add-on') addons.push(value);
    else groups.set(label, [...groups.get(label) ?? [], value]);
  }
  if (addons.length) groups.set('Add-ons', addons);
  return [...groups];
}

export default async function BookingDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Partial<BookingFilters>> }) {
  const { id } = await params;
  const { store, principal } = await requireOperationsStaff();
  const { state, version } = await store.load();
  const booking = state.bookings.find(row => row.id === id);
  if (!booking || !assignedTo(booking, principal)) notFound();
  const management = principal.role === 'management';
  const setup = management || principal.role === 'setup-team';
  const ops = state.operations ?? emptyOperations();
  const hold = ops.reservations.find(row => row.bookingId === id && row.phase !== 'released');
  const editableItems = management && booking.inventorySources && !booking.inventoryOverride &&
    ['Requested', 'Confirmed'].includes(booking.status) && (!hold || hold.phase === 'reserved') && booking.date >= today();
  const mappedItems = editableItems ? Object.entries(ops.recipes)
    .filter(([key, parts]) => key.startsWith('item:') && parts.every(part => ops.stock.some(stock => stock.sku === part.sku && !stock.archived)))
    .map(([key]) => key.slice(5)).sort((a, b) => a.localeCompare(b)) : [];
  const bookedItems = [...new Set(booking.inventorySources?.map(row => row.key.slice(5)) ?? [])];
  const invoices = ops.invoices.filter(row => row.bookingId === id);
  const invoice = invoices.at(-1);
  const billing = invoice && invoiceBalance(invoice, today());
  const schedule = booking.schedule;
  const insuranceAmount = (invoice?.lines ?? booking.lines)?.filter(isInsuranceLine)
    .reduce((sum, line) => sum + Math.round((line.amount ?? 0) * 100), 0) ?? 0;
  const insuranceRefund = booking.insuranceRefund;
  const awaitingPayment = Boolean(ops.workbookUsage && booking.status === 'Requested' && (!billing || billing.voided || billing.balance > 0));
  const canEdit = management && ['Requested', 'Confirmed'].includes(booking.status) && (!hold || hold.phase === 'reserved');
  const onsite = hold?.phase === 'delivered' && booking.visit?.arrival
    ? onsiteSteps.find(step => !booking.visit?.[step]) : undefined;
  const next = hold?.phase === 'reserved' && schedule ? 'packed'
    : hold?.phase === 'packed' ? 'delivered' : hold?.phase === 'delivered' && !onsite ? 'collected' : null;
  const photoUrl = (photoId: string) => `/staff/bookings/${id}/photos/${photoId}`;
  const timestamp = (at: string) => formatQatarDateTime(at);
  const visit = booking.visit ?? {};
  const gallery = (evidence: BookingEvidence, label: string) => evidence.photo && (
    <BookingPhotoGallery
      label={label}
      filename={`Mini-Splash-${id}-${evidence.id.slice(0, 8)}`}
      sources={Array.from({ length: evidence.photoCount ?? 1 }, (_, index) => photoUrl(bookingPhotoId(evidence.id, index)))}
    />
  );
  const stockName = (sku: string) => ops.stock.find(item => item.sku === sku)?.name ?? sku;
  const filters = bookingFilters(await searchParams);
  const query = bookingQuery(filters);
  const allRows = state.bookings.filter(order => assignedTo(order, principal)).map(order => bookingRow(state.packages, order, ops, today()));
  const matching = visibleBookings(allRows, filters);
  // Keep a position in the queue even if an action moves this booking out of the current filter.
  const matchingIds = new Set([...matching.map(row => row.id), id]);
  const queue = visibleBookings(allRows.filter(row => matchingIds.has(row.id)), bookingFilters({ sort: filters.sort }));
  const position = queue.findIndex(row => row.id === id);
  const previousBooking = queue[position - 1];
  const nextBooking = queue[position + 1];
  const stage = booking.status === 'Cancelled' ? 'Cancelled' :
    booking.status === 'Completed' ? 'Completed' :
    hold?.phase === 'returned' ? 'Return inspected' :
    hold?.phase === 'collected' ? 'Collected' :
    hold?.phase === 'delivered' ? 'Delivered' :
    hold?.phase === 'packed' ? 'Packed' :
    hold?.phase === 'reserved' ? 'Stock reserved' :
    schedule ? 'Schedule saved' : 'Awaiting schedule';
  const nextAction = bookingNextAction(booking, ops, today());
  return <div className="operations-desk booking-detail">
    <nav className="booking-record-nav" aria-label="Booking navigation">
      <a className="crumb" href={`/staff/bookings${query}`}>← Back to bookings</a>
      <div>
        {previousBooking && <a className="button small light" href={`/staff/bookings/${previousBooking.id}${query}`}>← Previous</a>}
        {nextBooking && <a className="button small light" href={`/staff/bookings/${nextBooking.id}${query}`}>Next →</a>}
      </div>
    </nav>
    <header className="booking-detail-head">
      <div className="booking-detail-identity">
        <p className="booking-ref">{booking.id}</p>
        <div className="booking-customer">
          <small>Customer</small>
          <h1>{booking.name || 'Customer'}</h1>
        </div>
      </div>
      <div className="booking-status-row" aria-label="Booking and payment status">
        <div><small>Booking</small><StatusChip kind="booking" value={booking.status} /></div>
        <div><small>Payment</small><StatusChip kind="payment" value={billing?.status ?? (booking.stockTracked ? 'Full payment simulated' : 'Uninvoiced')} /></div>
        {stage !== booking.status && <div><small>Fulfillment</small><StatusChip kind="fulfillment" value={stage} /></div>}
      </div>
    </header>
    {management && nextAction && <section className="booking-next-action" aria-label="Next step">
      <div><small className="booking-next-label">Next action</small><strong>{nextAction[0]}</strong><span>{nextAction[1]}</span></div>
      <a className="button small dark" href={nextAction[2]}>Open next step</a>
    </section>}
    {management && <BookingAssignment booking={booking} state={state} version={version} />}
    {editableItems && (bookedItems.length > 0 || mappedItems.length > 0) && <details className="booking-amendment">
      <summary>Edit booking items</summary>
      <OperationForm key={version} id={randomUUID()} version={version} bookingId={id} operation="amend-booking" label="Save booking & invoice">
        <div className="field-grid">
          <label className="field">Item to remove or replace<select name="replaceItem"><option value="">Keep existing items</option>{bookedItems.map(name => <option key={name}>{name}</option>)}</select></label>
          <label className="field">Item to add<select name="addItem" defaultValue=""><option value="">No new item</option>{mappedItems.map(name => <option key={name}>{name}</option>)}</select></label>
          <label className="field">Quantity<input name="amendQuantity" type="number" min={1} max={100} step={1} defaultValue={1} required /></label>
          <label className="field">Price adjustment (QAR)<input name="priceChange" type="number" step="0.01" min={-100000} max={100000} placeholder="0 for no price change" required /></label>
        </div>
        <p className="muted">Enter the total price difference. Use a negative amount to lower the invoice.</p>
      </OperationForm>
    </details>}
    <BookingSections
      hidePayment={!management}
      summary={
      <section className="panel booking-summary"><h2>Booking details</h2>
        <dl className="booking-facts">
          <div>
            <dt>Package</dt>
            <dd>{booking.packageName || booking.packageId || '—'}</dd>
          </div>
          <div>
            <dt>Event</dt>
            <dd>
              {staffDate(booking.date)}
              {booking.eventTime ? ` at ${formatQatarTime(booking.eventTime)}` : ''}
            </dd>
          </div>
          <div>
            <dt>Contact</dt>
            <dd className="booking-contact">
              {booking.tel && <a href={`tel:${booking.tel.replace(/\s+/g, '')}`}>{booking.tel}</a>}
              {booking.email && <a href={`mailto:${booking.email}`}>{booking.email}</a>}
              {!booking.tel && !booking.email && <span>—</span>}
            </dd>
          </div>
          <BookingLocation booking={booking} />
          {booking.notes && <div><dt>Customer notes</dt><dd>{booking.notes}</dd></div>}
          <div><dt>Total</dt><dd><strong>{money(Math.round((booking.quote ?? 0) * 100))}</strong></dd></div>
        </dl>
        {!!booking.chosen?.length && <div className="booking-selections"><h3>{booking.chosen.some(line => line.startsWith("Booking changes: ")) ? "Original selections and changes" : "Customer selections"}</h3>
          <dl className="booking-selection-groups">
            {customerSelectionGroups(booking.chosen).map(([label, values]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  {values.length === 1 ? values[0] : (
                    <ul>{values.map((value, index) => <li key={index}>{value}</li>)}</ul>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </div>}


      </section>
      }
      schedule={
      <section className="panel"><h2>Schedule</h2>
        {schedule && <dl className="ops-totals">{([['Event', schedule.eventTime], ['Delivery', schedule.delivery], ['Collection', schedule.collection]]).map(([label, time]) => <div className="booking-time-row" key={label}><dt>{label}</dt><dd>{time ? formatQatarDateTime(time) : '—'}</dd></div>)}</dl>}
        {awaitingPayment && management && <p className="muted">Settle the invoice before confirming this booking.</p>}
        {canEdit && <>
          <OperationForm key={version} id={randomUUID()} version={version} bookingId={id} operation="schedule" label="Save schedule">
            <ScheduleFields date={booking.date} eventTime={booking.eventTime} schedule={schedule} />
          </OperationForm>
          {booking.status === 'Requested' && schedule && !awaitingPayment && <OperationForm version={version} id={randomUUID()} bookingId={id} operation="confirm" label="Confirm and reserve stock" />}
        </>}


      </section>
      }
      delivery={
      <section className="panel"><h2>Delivery &amp; collection</h2>
        {!hold && <p className="muted">{booking.status === 'Cancelled' ? 'This booking was cancelled. No equipment is reserved.' : management ? 'Confirm the booking to reserve stock here.' : 'Packing will be available once management reserves stock.'}</p>}
        {hold && <p className="muted">{Object.keys(onsiteLabels).filter(key => visit[key as keyof typeof visit]).length} of {Object.keys(onsiteLabels).length} visits and event steps recorded</p>}
        {hold && <ol className="booking-visit">
          {Object.entries(onsiteLabels).map(([key, label]) => {
            const evidence = visit[key as keyof typeof visit];
            return <li key={key} data-done={Boolean(evidence)}>
              <strong>{evidence && <Icon name="check" />}{label}</strong>
              <span>{evidence ? <time dateTime={evidence.at}>{timestamp(evidence.at)} Qatar</time> : 'Pending'}</span>
              {evidence && gallery(evidence, `${label} photos`)}
              {evidence?.remark && <p className="booking-photo-remark">{evidence.remark}</p>}
            </li>;
          })}
        </ol>}
        <PackingProgress packing={setup && next === 'packed'} deliveredNext={setup && next === 'delivered'}>
        {setup && next === 'packed' && hold && <PackingChecklist
          key={JSON.stringify(hold.items)}
          bookingId={id}
          operationId={randomUUID()}
          version={version}
          items={hold.items.map(row => ({ ...row, name: stockName(row.sku) }))}
        />}
        {setup && next === 'delivered' && <OperationForm id={randomUUID()} version={version} bookingId={id} operation="fulfil" label="Record arrival">
          <input type="hidden" name="phase" value="delivered" />
        </OperationForm>}
        {setup && next === 'collected' && hold && <PackingChecklist
          key="collection"
          phase="collected"
          bookingId={id}
          operationId={randomUUID()}
          version={version}
          items={hold.items.filter(row => ops.stock.find(item => item.sku === row.sku)?.kind === 'equipment')
            .map(row => ({ ...row, name: stockName(row.sku) }))}
        />}
        </PackingProgress>
        {onsite && (management || (principal.role === 'setup-team' ? onsite === 'setup' : onsite !== 'setup')) && <OperationForm key={onsite} id={randomUUID()} version={version} bookingId={id} operation="onsite" label={`Record ${onsiteLabels[onsite].toLowerCase()}`}>
          <input type="hidden" name="step" value={onsite} />
          <PhotoField multiple required label={`${onsiteLabels[onsite]} photos (required)`} />
          <PhotoRemarkFields items={hold?.items.map(row => ({ sku: row.sku, name: stockName(row.sku) })) ?? []} />
        </OperationForm>}
        {!!hold?.items.length && next !== 'packed' && <details>
          <summary>{hold.phase === 'reserved' ? 'Reserved items' : 'Packed items'} ({hold.items.length})</summary>
          <ul className="booking-packed-items">
            {hold.items.map(({ sku, quantity }) => (
              <li key={sku}><span>{stockName(sku)}</span><strong>× {quantity}</strong></li>
            ))}
          </ul>
        </details>}
        {setup && hold?.phase === 'collected' && <OperationForm id={randomUUID()} version={version} bookingId={id} operation="return" label="Save inspected return">
          <p className="muted">Enter damaged or missing counts. Ready is calculated automatically.</p>
          <SearchableItems className="inspection-items" label="Search return items" rows={hold.items.filter(row => ops.stock.find(item => item.sku === row.sku)?.kind === 'equipment').map(row => ({
            id: row.sku,
            text: `${stockName(row.sku)} ${row.sku}`,
            content: <ReturnCounts {...row} name={stockName(row.sku)} />,
          }))} />
        </OperationForm>}
        {hold?.inspection && <ReturnReport rows={hold.inspection} issues={ops.exceptions.filter(issue => issue.bookingId === id)}
          visit={Object.values(visit)} remarks={booking.remarks ?? []} stockName={stockName} gallery={gallery} />}
        {management && (hold?.phase === 'returned' || booking.status === 'Completed') && <section id="booking-insurance">
          <h3>Refundable insurance{insuranceAmount > 0 && ` · ${money(insuranceAmount)}`}</h3>
          {insuranceRefund && <p className="muted">
            {insuranceRefund.status === 'approved'
              ? `${money(insuranceRefund.amount ?? 0)} approved`
              : insuranceRefund.status === 'refunded' ? insuranceRefund.amount === undefined ? 'Refund recorded' : `${money(insuranceRefund.amount)} refunded` : 'No refund'}
            {' · '}{insuranceRefund.actor} · {timestamp(insuranceRefund.at)} Qatar
          </p>}
          {insuranceRefund?.status !== 'refunded' && (insuranceRefund?.amount === undefined || insuranceRefund.status === 'approved') && insuranceAmount > 0 &&
            <OperationForm id={randomUUID()} version={version} bookingId={id} operation="insurance-refund" label="Save insurance decision">
              <label className="field">Amount refunded (QAR)
                <input name="insuranceAmount" type="number" min="0" max={(insuranceAmount / 100).toFixed(2)} step="0.01" required
                  readOnly={insuranceRefund?.status === 'approved'} defaultValue={insuranceRefund?.status === 'approved' ? ((insuranceRefund.amount ?? 0) / 100).toFixed(2) : undefined} />
              </label>
              <small className="muted">Enter 0 for no refund. If you returned money to the customer, enter the amount sent.</small>
            </OperationForm>}
        </section>}
        {management && booking.status === 'Confirmed' && hold?.phase === 'returned' && <OperationForm id={randomUUID()} version={version} bookingId={id} operation="complete" label="Complete booking" />}
        {hold?.phase === 'returned' && <p>Equipment available after {formatQatarDateTime(hold.until)} Qatar</p>}
      </section>
      }
      payment={management &&
      <section className="panel"><h2>Invoice &amp; payments</h2>
        {booking.payment === 'Simulated' && <p className="muted">Demo payment · Record funds when received.</p>}
        {(booking.payment === 'Pending' || booking.payment === 'Awaiting payment') && !(billing && billing.paid > 0) && (
          <p className="muted">Awaiting card payment.</p>
        )}
        {invoice && billing && <>
          <div className="invoice-toolbar">
            <div><strong>{invoice.number}</strong><br /><small>Issued {invoice.issued} · Due {invoice.due}</small></div>
            <StatusChip kind="payment" value={billing.status} />
            <a className="button small light" href={`/staff/invoices/${invoice.number}?from=booking`}>View invoice</a>
          </div>
          <dl className="ops-totals">
            <dt>Invoice total</dt><dd>{money(invoice.total)}</dd>
            <dt>Payments received</dt><dd>{money(invoice.entries.filter(entry => entry.type === 'payment').reduce((sum, entry) => sum + entry.amount, 0))}</dd>
            {insuranceRefund?.status === 'refunded' && insuranceRefund.amount !== undefined && <><dt>Insurance refunded</dt><dd>{money(insuranceRefund.amount)}</dd></>}
            <dt className="invoice-balance">Balance due</dt><dd className="invoice-balance">{money(billing.balance)}</dd>
          </dl>
          {!billing.voided && billing.balance > 0 && <details className="ops-entries"><summary>Record a cash or card payment</summary>
            <OperationForm version={version} id={randomUUID()} bookingId={id} operation="entry" label="Save payment">
              <input type="hidden" name="entryType" value="payment" />
              <label className="field">Amount received (QAR)<input name="amount" type="number" min="0.01" max={(billing.balance / 100).toFixed(2)} step="0.01" required readOnly={Boolean(ops.workbookUsage)} defaultValue={(billing.balance / 100).toFixed(2)} /></label>
              <label className="field">Method<select name="method"><option>Cash</option><option>Card terminal</option></select></label>
              <label className="field">Reference<input name="reference" required maxLength={160} /></label>
            </OperationForm>
          </details>}
        </>}
        {(!invoice || billing?.voided) && booking.status !== 'Cancelled' && <OperationForm id={randomUUID()} version={version} bookingId={id} operation="invoice" label="Issue invoice"><label className="field">Due date<input type="date" name="due" required min={today()} defaultValue={booking.date >= today() ? booking.date : today()} /></label></OperationForm>}
      </section>
      }
      remarks={
      <section className="panel"><h2>Staff remarks</h2>
        <OperationForm id={randomUUID()} version={version} bookingId={id} operation="remark" label="Add remark">
          <label className="field">Item (optional)<select name="remarkItem"><option value="">General remark</option>{hold?.items.map(row => <option key={row.sku} value={`${stockName(row.sku)} (${row.sku})`}>{stockName(row.sku)}</option>)}</select></label>
          <label className="field">Note<textarea name="remark" rows={3} maxLength={1500} placeholder="Describe what happened or which item was damaged" /></label>
          <PhotoField multiple label="Attach photos (optional)" />
        </OperationForm>
        {!booking.remarks?.length && <p className="muted">No remarks yet. Add a note or photo above for the team.</p>}
        <ul className="ops-list">{booking.remarks?.slice().reverse().map(remark => <li key={remark.id}>
          {remark.text && <p className="booking-remark-text">{remark.text}</p>}
          <small>{remark.actor} · {timestamp(remark.at)} Qatar</small>
          {gallery(remark, 'Remark photos')}
        </li>)}</ul>
      </section>
      }
      activity={
      <section className="panel"><h2>Activity</h2>
        {booking.createdAt && <p>Website booking received · {formatQatarDateTime(booking.createdAt)}</p>}
        <ul className="ops-list">{ops.activity.filter(row => row.bookingId === id).slice().reverse().map(row => <li key={row.id}>{row.text}<br /><small>{row.actor} · {formatQatarDateTime(row.at)}</small></li>)}</ul>
      </section>
      }
    />
    {management && ['Requested', 'Confirmed'].includes(booking.status) && (!hold || ['reserved', 'packed'].includes(hold.phase)) && <details className="danger-section"><summary>Cancel booking</summary><p>Cancellation releases reserved stock. Handle any refund separately.</p><OperationForm id={randomUUID()} version={version} bookingId={id} operation="cancel" confirmation={`Cancel ${id} and release its equipment? This cannot be undone here. Payments are not refunded automatically.`} label="Cancel and release stock" /></details>}
  </div>;
}
