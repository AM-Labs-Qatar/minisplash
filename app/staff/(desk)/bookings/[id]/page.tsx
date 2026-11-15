import { randomUUID } from 'node:crypto';
import { notFound } from 'next/navigation';
import { today } from '../../../../../lib/domain/booking';
import { emptyOperations, invoiceBalance, money } from '../../../../../lib/operations/model';
import { staffDate } from '../../../../../lib/staff/desk';
import { loadStaffDesk } from '../../actions';
import { OperationForm } from '../../operation-form';
import { bookingFilters, bookingQuery, bookingRow, visibleBookings, type BookingFilters } from '../booking-list';
import { StatusChip } from '../status-chip';

export default async function BookingDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Partial<BookingFilters>> }) {
  const { id } = await params;
  const { state, version } = await loadStaffDesk();
  const booking = state.bookings.find(row => row.id === id);
  if (!booking) notFound();
  const ops = state.operations ?? emptyOperations();
  const hold = ops.reservations.find(row => row.bookingId === id && row.phase !== 'released');
  const invoices = ops.invoices.filter(row => row.bookingId === id);
  const invoice = invoices.at(-1);
  const billing = invoice && invoiceBalance(invoice, today());
  const schedule = booking.schedule;
  const awaitingPayment = Boolean(ops.workbookUsage && booking.status === 'Requested' && (!billing || billing.voided || billing.balance > 0));
  const canEdit = ['Requested', 'Confirmed'].includes(booking.status) && (!hold || hold.phase === 'reserved');
  const next = hold?.phase === 'reserved' && schedule ? 'packed' : hold?.phase === 'packed' ? 'delivered' : hold?.phase === 'delivered' ? 'collected' : null;
  const stockName = (sku: string) => ops.stock.find(item => item.sku === sku)?.name ?? sku;
  const currentItems = hold?.items ?? booking.inventoryOverride;
  const filters = bookingFilters(await searchParams);
  const query = bookingQuery(filters);
  const allRows = state.bookings.map(order => bookingRow(state.packages, order, ops, today()));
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
  const nextAction = booking.status === 'Cancelled' || booking.status === 'Completed' ? null :
    hold?.phase === 'returned' ? ['Complete booking', 'Return inspection is saved. Close the booking when your work is finished.', '#delivery-progress'] :
    hold?.phase === 'collected' ? ['Inspect returned equipment', 'Record what came back ready, damaged or missing.', '#delivery-progress'] :
    next ? [`Mark ${next}`, 'Update the booking when this step is done.', '#delivery-progress'] :
    awaitingPayment && schedule ? ['Record full payment', 'Issue an invoice if needed and record the full balance to unlock confirmation.', '#booking-payment'] :
    booking.status === 'Requested' && schedule ? ['Confirm and reserve stock', 'Confirmation checks stock and changes the request to Confirmed.', '#booking-schedule'] :
    ['Save the schedule', 'Set the event, delivery and collection times.', '#booking-schedule'];
  return <div className="operations-desk booking-detail">
    <nav className="booking-record-nav" aria-label="Booking navigation">
      <a className="crumb" href={`/staff/bookings${query}`}>← Back to bookings</a>
      <div>
        {previousBooking && <a className="button small light" href={`/staff/bookings/${previousBooking.id}${query}`}>← Previous</a>}
        {nextBooking && <a className="button small light" href={`/staff/bookings/${nextBooking.id}${query}`}>Next →</a>}
      </div>
    </nav>
    <header className="booking-detail-head">
      <div>
        <p className="booking-ref">{booking.id}</p>
        <h1>{booking.name || 'Customer'}</h1>
        <p className="booking-meta">{booking.packageName || booking.packageId}</p>
        <p className="booking-meta">
          {staffDate(booking.date)}
          {booking.eventTime ? ` at ${booking.eventTime}` : ''}
        </p>
      </div>
      <div className="booking-status-row" aria-label="Booking status">
        <StatusChip kind="booking" value={booking.status} />
        <StatusChip kind="payment" value={billing?.status ?? (booking.stockTracked ? 'Full payment simulated' : 'Uninvoiced')} />
        <StatusChip kind="fulfillment" value={stage} />
      </div>
    </header>
    {nextAction && <section className="booking-next-action" aria-label="Next step">
      <div><strong>{nextAction[0]}</strong><span>{nextAction[1]}</span></div>
      <a className="button small dark" href={nextAction[2]}>Go to step</a>
    </section>}
    <nav className="inventory-jump" aria-label="Booking sections">
      <a href="#booking-schedule">Schedule</a><a href="#booking-payment">Invoice &amp; payments</a><a href="#delivery-progress">Delivery &amp; return</a><a href="#booking-activity">Activity</a>
    </nav>
    <div className="ops-grid">
      <section className="panel"><h2>Party</h2>
        <dl className="booking-facts">
          <div>
            <dt>Contact</dt>
            <dd className="booking-contact">
              {booking.email ? <a href={`mailto:${booking.email}`}>{booking.email}</a> : <span>-</span>}
              {booking.tel ? <a href={`tel:${booking.tel.replace(/\s+/g, '')}`}>{booking.tel}</a> : null}
            </dd>
          </div>
          <div>
            <dt>Delivery</dt>
            <dd className="booking-delivery">
              {booking.delivery?.area ? <span>{booking.delivery.area}</span> : null}
              {booking.location ? <span>{booking.location}</span> : null}
              {!booking.delivery?.area && !booking.location ? <span>-</span> : null}
            </dd>
          </div>
          {booking.pin && <div><dt>Map</dt><dd><a href={`https://www.google.com/maps/search/?api=1&query=${booking.pin.lat},${booking.pin.lng}`} target="_blank" rel="noreferrer">Open pin</a></dd></div>}
          {booking.notes && <div><dt>Notes</dt><dd>{booking.notes}</dd></div>}
          <div><dt>Total</dt><dd><strong>{money(Math.round((booking.quote ?? 0) * 100))}</strong></dd></div>
        </dl>
        {!!booking.chosen?.length && <ul className="ops-list booking-chosen">{booking.chosen.map((line, index) => <li key={index}>{line}</li>)}</ul>}
      </section>
      <section className="panel" id="booking-schedule"><h2>Schedule</h2>
        {schedule && <dl className="ops-totals">{([['Event', schedule.eventTime], ['Delivery', schedule.delivery], ['Collection', schedule.collection]]).map(([label, time]) => <div className="booking-time-row" key={label}><dt>{label}</dt><dd>{time?.replace('T', ' ')}</dd></div>)}</dl>}
        {canEdit && <>
          <OperationForm id={randomUUID()} version={version} bookingId={id} operation="schedule" label="Save schedule">
            <div className="field-grid">
              <label className="field">Event start (Qatar)<input type="datetime-local" name="eventTime" required defaultValue={schedule?.eventTime ?? (booking.eventTime ? `${booking.date}T${booking.eventTime}` : '')} /></label>
              <label className="field">Delivery<input type="datetime-local" name="delivery" required defaultValue={schedule?.delivery} /></label>
              <label className="field">Collection<input type="datetime-local" name="collection" required defaultValue={schedule?.collection} /></label>
            </div>
            <details><summary>Stock quantity options</summary><div className="field-grid">
              <label className="field">Stock quantities<select name="manual" defaultValue={booking.inventoryOverride ? 'yes' : 'no'}><option value="no">Keep current quantities</option><option value="mapping">Recalculate from stock mappings</option><option value="yes">Use quantities below</option></select></label>
              <label className="field full">Manual stock quantities, one SKU and quantity per line<textarea name="quantities" rows={3} placeholder="SLIDE-01, 1" defaultValue={currentItems?.map(row => `${row.sku}, ${row.quantity}`).join('\n')} /></label>
            </div></details>
          </OperationForm>
          {booking.status === 'Requested' && schedule && !awaitingPayment && <OperationForm version={version} id={randomUUID()} bookingId={id} operation="confirm" label="Confirm and reserve stock" />}
        </>}
        {['Requested', 'Confirmed'].includes(booking.status) && (!hold || ['reserved', 'packed'].includes(hold.phase)) && <details><summary>Cancel booking</summary><OperationForm id={randomUUID()} version={version} bookingId={id} operation="cancel" label="Cancel and release stock" /></details>}

      </section>
      <section className="panel" id="delivery-progress"><h2>Delivery &amp; return</h2>
        {!hold && <p className="muted">Confirm the booking to reserve stock here.</p>}
        {!!hold?.items.length && <ul className="ops-list">{hold.items.map(row => <li key={row.sku}>{stockName(row.sku)} <b>× {row.quantity}</b></li>)}</ul>}
        {next && <OperationForm id={randomUUID()} version={version} bookingId={id} operation="fulfil" label={`Mark ${next}`}><input type="hidden" name="phase" value={next} /></OperationForm>}
        {hold?.phase === 'collected' && <OperationForm id={randomUUID()} version={version} bookingId={id} operation="return" label="Save inspected return">
          {hold.items.filter(row => ops.stock.find(item => item.sku === row.sku)?.kind === 'equipment').map(row => <fieldset key={row.sku} className="ops-inspection">
            <legend>{stockName(row.sku)} ({row.quantity} dispatched)</legend><input type="hidden" name="sku" value={row.sku} />
            <div className="field-grid">{[['good', 'Ready'], ['damaged', 'Damaged'], ['missing', 'Missing']].map(([key, label]) => <label key={key} className="field">{label}<input type="number" min={0} max={row.quantity} name={`${key}-${row.sku}`} defaultValue={key === 'good' ? row.quantity : 0} required /></label>)}</div>
          </fieldset>)}
        </OperationForm>}
        {hold?.inspection && <ul className="ops-list">{hold.inspection.map(row => <li key={row.sku}>{stockName(row.sku)} · {row.quantity} ready, {row.damaged} damaged, {row.missing} missing</li>)}</ul>}
        {booking.status === 'Confirmed' && hold?.phase === 'returned' && <OperationForm id={randomUUID()} version={version} bookingId={id} operation="complete" label="Complete booking" />}
        {hold?.phase === 'returned' && <p>Equipment available after {new Date(hold.until).toLocaleString('en-GB', { timeZone: 'Asia/Qatar' })} Qatar</p>}
      </section>
      <section className="panel" id="booking-payment"><h2>Invoice &amp; payments</h2>
        <p>Issue an invoice and record the full outstanding balance when payment is received. Payment status updates separately from booking status.</p>
        {booking.payment === 'Simulated' && <p className="muted">Website checkout simulated payment. Only record money actually received.</p>}
        {(booking.payment === 'Pending' || booking.payment === 'Awaiting payment') && !(billing && billing.paid > 0) && (
          <p className="muted">Card checkout is pending. The gateway webhook posts payment when it clears.</p>
        )}
        {invoice && billing && <>
          <div className="invoice-toolbar">
            <div><strong>{invoice.number}</strong><br /><small>Issued {invoice.issued} · Due {invoice.due}</small></div>
            <span className="invoice-status" data-status={billing.status}>{billing.status}</span>
            <a className="button small light" href={`/staff/invoices/${invoice.number}/pdf`}>Download PDF</a>
          </div>
          <dl className="ops-totals"><dt>Invoiced</dt><dd>{money(invoice.total)}</dd><dt>Paid after refunds</dt><dd>{money(billing.paid)}</dd><dt>Credits</dt><dd>{money(billing.credited)}</dd><dt className="invoice-balance">Balance due</dt><dd className="invoice-balance">{money(billing.balance)}</dd>{billing.refundDue > 0 && <><dt>Refund due</dt><dd>{money(billing.refundDue)}</dd></>}</dl>
          {!billing.voided && <div className="ops-entries">
            {(['payment', 'credit', 'refund', 'void'] as const).filter(type => type !== 'payment' || billing.balance > 0).map(type => <details key={type}><summary>{type === 'void' ? 'Void invoice' : `Record ${type}`}</summary>
              <OperationForm version={version} id={randomUUID()} bookingId={id} operation="entry" label={type === 'void' ? 'Void invoice' : `Save ${type}`}>
                <input type="hidden" name="entryType" value={type} />
                {type !== 'void' && <label className="field">Amount (QAR)<input name="amount" type="number" min="0.01" step="0.01" required readOnly={type === 'payment' && Boolean(ops.workbookUsage)} defaultValue={type === 'payment' && ops.workbookUsage ? (billing.balance / 100).toFixed(2) : undefined} /></label>}
                {type === 'payment' && <label className="field">Method<select name="method">{['Cash', 'Bank transfer', 'Card terminal', 'Other'].map(method => <option key={method}>{method}</option>)}</select></label>}
                {type === 'refund' && <label className="field">Original payment<select name="paymentId" required><option value="">Select payment</option>{invoice.entries.filter(row => row.type === 'payment').map(row => <option key={row.id} value={row.id}>{row.method} · {row.reference} · {money(row.amount)}</option>)}</select></label>}
                <label className="field">{type === 'payment' || type === 'refund' ? 'Reference' : 'Reason'}<input name="reference" required maxLength={160} /></label>
              </OperationForm>
            </details>)}
          </div>}
          {invoice.entries.some(row => row.method === 'Card online') && (
            <p className="muted">Card online refunds go through the payment gateway, then this ledger.</p>
          )}
        </>}
        {(!invoice || billing?.voided) && booking.status !== 'Cancelled' && <OperationForm id={randomUUID()} version={version} bookingId={id} operation="invoice" label="Issue invoice"><label className="field">Due date<input type="date" name="due" required min={today()} defaultValue={booking.date >= today() ? booking.date : today()} /></label></OperationForm>}
      </section>
      <section className="panel" id="booking-activity"><h2>Activity</h2>
        {booking.createdAt && <p>Website booking received · {new Date(booking.createdAt).toLocaleString('en-GB', { timeZone: 'Asia/Qatar' })}</p>}
        <ul className="ops-list">{ops.activity.filter(row => row.bookingId === id).slice().reverse().map(row => <li key={row.id}>{row.text}<br /><small>{row.actor} · {new Date(row.at).toLocaleString('en-GB', { timeZone: 'Asia/Qatar' })}</small></li>)}</ul>
      </section>
    </div>
  </div>;
}
