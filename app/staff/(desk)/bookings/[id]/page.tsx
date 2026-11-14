import { randomUUID } from 'node:crypto';
import { notFound } from 'next/navigation';
import { today } from '../../../../../lib/domain/booking';
import { emptyOperations, invoiceBalance, money } from '../../../../../lib/operations/model';
import { loadStaffDesk } from '../../actions';
import { OperationForm } from '../../operation-form';

export default async function BookingDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { state } = await loadStaffDesk();
  const booking = state.bookings.find(row => row.id === id);
  if (!booking) notFound();
  const ops = state.operations ?? emptyOperations();
  const hold = ops.reservations.find(row => row.bookingId === id && row.phase !== 'released');
  const invoices = ops.invoices.filter(row => row.bookingId === id);
  const invoice = invoices.at(-1);
  const billing = invoice && invoiceBalance(invoice, today());
  const schedule = booking.schedule;
  const canEdit = ['Requested', 'Confirmed'].includes(booking.status) && (!hold || hold.phase === 'reserved');
  const next = hold?.phase === 'reserved' ? 'packed' : hold?.phase === 'packed' ? 'delivered' : hold?.phase === 'delivered' ? 'collected' : null;
  const stockName = (sku: string) => ops.stock.find(item => item.sku === sku)?.name ?? sku;
  const currentItems = hold?.items ?? booking.inventoryOverride;
  return <div className="operations-desk">
    <a href="/staff/bookings" className="crumb">Back to bookings</a>
    <div className="staff-page-title"><h1>{booking.id}</h1><p>{booking.name || 'Customer'} · {booking.packageName || booking.packageId} · {booking.date} {booking.eventTime ?? ''}</p></div>
    <div className="metrics">
      <div className="panel"><strong>{booking.status}</strong><small>Booking</small></div>
      <div className="panel"><strong>{billing?.status ?? 'Uninvoiced'}</strong><small>Payment</small></div>
      <div className="panel"><strong className="ops-phase">{hold?.phase ?? 'Unscheduled'}</strong><small>Fulfillment</small></div>
    </div>
    <div className="ops-grid">
      <section className="panel"><h2>Party and delivery</h2>
        <p>{booking.email} {booking.tel}</p><p>{booking.delivery?.area} · {booking.location}</p>
        {booking.pin && <a href={`https://www.google.com/maps/search/?api=1&query=${booking.pin.lat},${booking.pin.lng}`} target="_blank" rel="noreferrer">Open delivery pin</a>}
        {booking.notes && <p>{booking.notes}</p>}
        <ul className="ops-list">{booking.chosen?.map((line, index) => <li key={index}>{line}</li>)}</ul>
        <p><strong>{money(Math.round((booking.quote ?? 0) * 100))}</strong> booking total</p>
        {canEdit && <>
          <OperationForm id={randomUUID()} bookingId={id} operation="schedule" label="Save schedule">
            <div className="field-grid">
              <label className="field">Event start (Qatar)<input type="datetime-local" name="eventTime" required defaultValue={schedule?.eventTime ?? (booking.eventTime ? `${booking.date}T${booking.eventTime}` : '')} /></label>
              <label className="field">Delivery<input type="datetime-local" name="delivery" required defaultValue={schedule?.delivery} /></label>
              <label className="field">Collection<input type="datetime-local" name="collection" required defaultValue={schedule?.collection} /></label>
              <label className="field">Use manual quantities<select name="manual" defaultValue={booking.inventoryOverride ? 'yes' : 'no'}><option value="no">Keep current quantities</option><option value="mapping">Recalculate from stock mappings</option><option value="yes">Use quantities below</option></select></label>
              <label className="field full">Manual stock quantities, one SKU and quantity per line<textarea name="quantities" rows={3} placeholder="SLIDE-01, 1" defaultValue={currentItems?.map(row => `${row.sku}, ${row.quantity}`).join('\n')} /></label>
            </div>
          </OperationForm>
          {booking.status === 'Requested' && schedule && <OperationForm id={randomUUID()} bookingId={id} operation="confirm" label="Confirm and reserve stock" />}
        </>}
        {['Requested', 'Confirmed'].includes(booking.status) && (!hold || ['reserved', 'packed'].includes(hold.phase)) && <details><summary>Cancel booking</summary><OperationForm id={randomUUID()} bookingId={id} operation="cancel" label="Cancel and release stock" /></details>}
        {booking.status === 'Confirmed' && hold?.phase === 'returned' && <OperationForm id={randomUUID()} bookingId={id} operation="complete" label="Complete booking" />}
      </section>
      <section className="panel"><h2>Fulfillment</h2>
        {!hold && <p className="muted">Scheduled stock appears here after confirmation.</p>}
        {!!hold?.items.length && <ul className="ops-list">{hold.items.map(row => <li key={row.sku}>{stockName(row.sku)} <b>× {row.quantity}</b></li>)}</ul>}
        {next && <OperationForm id={randomUUID()} bookingId={id} operation="fulfil" label={`Mark ${next}`}><input type="hidden" name="phase" value={next} /></OperationForm>}
        {hold?.phase === 'collected' && <OperationForm id={randomUUID()} bookingId={id} operation="return" label="Save inspected return">
          {hold.items.filter(row => ops.stock.find(item => item.sku === row.sku)?.kind === 'equipment').map(row => <fieldset key={row.sku} className="ops-inspection">
            <legend>{stockName(row.sku)} ({row.quantity} dispatched)</legend><input type="hidden" name="sku" value={row.sku} />
            <div className="field-grid">{[['good', 'Ready'], ['damaged', 'Damaged'], ['missing', 'Missing']].map(([key, label]) => <label key={key} className="field">{label}<input type="number" min={0} max={row.quantity} name={`${key}-${row.sku}`} defaultValue={key === 'good' ? row.quantity : 0} required /></label>)}</div>
          </fieldset>)}
        </OperationForm>}
        {hold?.inspection && <ul className="ops-list">{hold.inspection.map(row => <li key={row.sku}>{stockName(row.sku)} · {row.quantity} ready, {row.damaged} damaged, {row.missing} missing</li>)}</ul>}
        {hold?.phase === 'returned' && <p>Turnaround ends {new Date(hold.until).toLocaleString('en-GB', { timeZone: 'Asia/Qatar' })} Qatar</p>}
      </section>
      <section className="panel"><h2>Invoice and payments</h2>
        {invoice && billing && <>
          <a href={`/staff/invoices/${invoice.number}/pdf`}>Download {invoice.number} PDF</a>
          <dl className="ops-totals"><dt>Invoiced</dt><dd>{money(invoice.total)}</dd><dt>Paid after refunds</dt><dd>{money(billing.paid)}</dd><dt>Credits</dt><dd>{money(billing.credited)}</dd><dt>Balance due</dt><dd>{money(billing.balance)}</dd>{billing.refundDue > 0 && <><dt>Refund due</dt><dd>{money(billing.refundDue)}</dd></>}<dt>Due date</dt><dd>{invoice.due}</dd></dl>
          {!billing.voided && <div className="ops-entries">
            {(['payment', 'credit', 'refund', 'void'] as const).map(type => <details key={type}><summary>{type === 'void' ? 'Void invoice' : `Record ${type}`}</summary>
              <OperationForm id={randomUUID()} bookingId={id} operation="entry" label={type === 'void' ? 'Void invoice' : `Save ${type}`}>
                <input type="hidden" name="entryType" value={type} />
                {type !== 'void' && <label className="field">Amount (QAR)<input name="amount" type="number" min="0.01" step="0.01" required /></label>}
                {type === 'payment' && <label className="field">Method<select name="method">{['Cash', 'Bank transfer', 'Card terminal', 'Other'].map(method => <option key={method}>{method}</option>)}</select></label>}
                {type === 'refund' && <label className="field">Original payment<select name="paymentId" required><option value="">Select payment</option>{invoice.entries.filter(row => row.type === 'payment').map(row => <option key={row.id} value={row.id}>{row.reference} · {money(row.amount)}</option>)}</select></label>}
                <label className="field">{type === 'payment' || type === 'refund' ? 'Reference' : 'Reason'}<input name="reference" required maxLength={160} /></label>
              </OperationForm>
            </details>)}
          </div>}
        </>}
        {(!invoice || billing?.voided) && booking.status !== 'Cancelled' && <OperationForm id={randomUUID()} bookingId={id} operation="invoice" label="Issue invoice"><label className="field">Due date<input type="date" name="due" required min={today()} defaultValue={booking.date >= today() ? booking.date : today()} /></label></OperationForm>}
        {invoices.map(record => <details className="ops-ledger" key={record.number}><summary>{record.number} ledger ({record.entries.length})</summary><a href={`/staff/invoices/${record.number}/pdf`}>Download PDF</a><ul className="ops-list">{record.entries.map(entry => <li key={entry.id}><b className="ops-phase">{entry.type}</b> {money(entry.amount)} · {entry.method || ''} {entry.reference}<br /><small>{entry.actor} · {new Date(entry.at).toLocaleString('en-GB', { timeZone: 'Asia/Qatar' })}</small></li>)}</ul></details>)}
      </section>
      <section className="panel"><h2>Activity</h2>
        {booking.createdAt && <p>Website booking received · {new Date(booking.createdAt).toLocaleString('en-GB', { timeZone: 'Asia/Qatar' })}</p>}
        <ul className="ops-list">{ops.activity.filter(row => row.bookingId === id).slice().reverse().map(row => <li key={row.id}>{row.text}<br /><small>{row.actor} · {new Date(row.at).toLocaleString('en-GB', { timeZone: 'Asia/Qatar' })}</small></li>)}</ul>
      </section>
    </div>
  </div>;
}
