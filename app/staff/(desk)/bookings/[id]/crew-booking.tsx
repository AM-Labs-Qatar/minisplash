import { randomUUID } from 'node:crypto';
import type { ClubBooking, ClubState } from '../../../../../lib/infrastructure/store/types';
import { emptyOperations } from '../../../../../lib/operations/model';
import { bookingPhotoId, onsiteLabels, onsiteSteps, type BookingEvidence } from '../../../../../lib/operations/evidence';
import { formatQatarDateTime } from '../../../../../lib/domain/qatar-time';
import { staffDate } from '../../../../../lib/staff/desk';
import { ROLE_LABELS, type StaffIdentity } from '../../../../../lib/staff/roles';
import { OperationForm } from '../../operation-form';
import { PhotoField } from '../../photo-field';
import { PackingChecklist } from './packing-checklist';
import { PackingProgress } from './packing-progress';
import { BookingPhotoGallery } from './photo-gallery';

export function CrewBookingDetail({ booking, state, version, staff }: { booking: ClubBooking; state: ClubState; version: number; staff: StaffIdentity }) {
  const ops = state.operations ?? emptyOperations();
  const hold = ops.reservations.find(row => row.bookingId === booking.id && row.phase !== 'released');
  const setup = staff.role === 'setup-team';
  const active = booking.status === 'Confirmed';
  const onsite = hold?.phase === 'delivered' && booking.visit?.arrival ? onsiteSteps.find(step => !booking.visit?.[step]) : undefined;
  const phase = !active ? null : hold?.phase === 'reserved' && booking.schedule ? 'packed' : hold?.phase === 'packed' ? 'delivered' : hold?.phase === 'delivered' && !onsite ? 'collected' : null;
  const ownOnsite = onsite && (setup ? onsite === 'setup' : onsite !== 'setup') ? onsite : undefined;
  const stockName = (sku: string) => ops.stock.find(item => item.sku === sku)?.name ?? sku;
  const gallery = (evidence: BookingEvidence, label: string) => evidence.photo && <BookingPhotoGallery label={label} filename={`Mini-Splash-${booking.id}-${evidence.id.slice(0,8)}`} sources={Array.from({length:evidence.photoCount ?? 1},(_,index) => `/staff/bookings/${booking.id}/photos/${bookingPhotoId(evidence.id,index)}`)} />;
  const teamName = (id: string) => state.staffUsers?.find(user => user.id === id)?.name ?? 'Former team member';
  const actionReady = Boolean((setup && phase) || ownOnsite || (setup && hold?.phase === 'collected'));
  return <div className="operations-desk crew-booking">
    <a className="crumb" href="/staff/schedule">← Back to my schedule</a>
    <header className="booking-detail-head"><div><small>{booking.id} · {booking.status}</small><h1>{booking.name || 'Customer'}</h1><p>{booking.packageName || booking.packageId} · {staffDate(booking.date)}</p></div><span className="staff-role-badge">{ROLE_LABELS[staff.role]}</span></header>
    <section className="panel"><h2>Event details</h2><dl className="booking-facts">
      {booking.schedule && [['Delivery',booking.schedule.delivery],['Event',booking.schedule.eventTime],['Collection',booking.schedule.collection]].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value ? formatQatarDateTime(value) : 'Not scheduled'}</dd></div>)}
      {!booking.schedule && <div><dt>Time</dt><dd>{booking.eventTime || 'Not scheduled'}</dd></div>}
      <div><dt>Location</dt><dd>{[booking.delivery?.area,booking.location].filter(Boolean).join(' · ') || 'Not provided'}</dd></div>
      {booking.tel && <div><dt>Customer contact</dt><dd><a href={`tel:${booking.tel.replace(/\s+/g,'')}`}>{booking.tel}</a></dd></div>}
      {booking.pin && <div><dt>Map</dt><dd><a href={`https://www.google.com/maps/search/?api=1&query=${booking.pin.lat},${booking.pin.lng}`} target="_blank" rel="noreferrer">Open location</a></dd></div>}
      {booking.notes && <div><dt>Customer notes</dt><dd>{booking.notes}</dd></div>}
      <div><dt>Event supervisors</dt><dd>{booking.crew?.supervisors.map(teamName).join(', ') || 'Not assigned'}</dd></div>
      <div><dt>Setup team</dt><dd>{booking.crew?.setup.map(teamName).join(', ') || 'Not assigned'}</dd></div>
    </dl></section>
    <section className="panel crew-current-step" id="delivery-progress"><h2>{actionReady ? 'Your next step' : 'Event progress'}</h2>
      {!active && <p>{booking.status === 'Requested' ? 'Waiting for Management to confirm and schedule this booking.' : `This booking is ${booking.status.toLowerCase()}.`}</p>}
      {active && !hold && <p>Waiting for Management to reserve the equipment.</p>}
      {active && hold && !actionReady && <p>{hold.phase === 'reserved' ? setup ? 'Waiting for Management to save the delivery schedule.' : 'Waiting for the Setup team to pack, arrive and finish setup.' : hold.phase === 'packed' ? 'Waiting for the Setup team to record arrival.' : onsite === 'setup' ? 'Waiting for the Setup team to finish setup.' : onsite ? 'Waiting for the Event supervisor to record event start and end.' : hold.phase === 'returned' ? 'Equipment inspection saved.' : 'Your steps are complete.'}</p>}
      <PackingProgress packing={setup && phase === 'packed'} deliveredNext={setup && phase === 'delivered'}>
        {setup && phase === 'packed' && hold && <PackingChecklist key={JSON.stringify(hold.items)} bookingId={booking.id} operationId={randomUUID()} version={version} items={hold.items.map(row => ({...row,name:stockName(row.sku)}))} />}
        {setup && phase && phase !== 'packed' && <OperationForm id={randomUUID()} version={version} bookingId={booking.id} operation="fulfil" label={phase === 'delivered' ? 'Record arrival' : 'Mark collected'}><input type="hidden" name="phase" value={phase} /></OperationForm>}
      </PackingProgress>
      {active && ownOnsite && <OperationForm key={ownOnsite} id={randomUUID()} version={version} bookingId={booking.id} operation="onsite" label={`Record ${onsiteLabels[ownOnsite].toLowerCase()}`}><input type="hidden" name="step" value={ownOnsite} /><PhotoField multiple required={ownOnsite !== 'setup'} label={`${onsiteLabels[ownOnsite]} photos${ownOnsite === 'setup' ? ' (optional)' : ' (required)'}`} /></OperationForm>}
      {setup && active && hold?.phase === 'collected' && <OperationForm id={randomUUID()} version={version} bookingId={booking.id} operation="return" label="Save equipment inspection">
        {hold.items.filter(row => ops.stock.find(item => item.sku === row.sku)?.kind === 'equipment').map(row => <fieldset className="ops-inspection" key={row.sku}><legend>{stockName(row.sku)} · {row.quantity} collected</legend><input type="hidden" name="sku" value={row.sku} /><div className="field-grid">{[['good','Ready'],['damaged','Damaged'],['missing','Missing']].map(([key,label]) => <label className="field" key={key}>{label}<input type="number" name={`${key}-${row.sku}`} min={0} max={row.quantity} defaultValue={key==='good'?row.quantity:0} required /></label>)}</div></fieldset>)}
      </OperationForm>}
      {setup && (hold?.phase === 'returned' || booking.status === 'Completed') && <details className="crew-insurance" open={!booking.insuranceRefund}><summary>Insurance return · {booking.insuranceRefund ? booking.insuranceRefund.status === 'refunded' ? 'Refunded' : 'Not refunded' : 'Not recorded'}</summary><OperationForm id={randomUUID()} version={version} bookingId={booking.id} operation="insurance-refund" label="Save refund status"><label className="field">Was the insurance returned?<select name="insuranceStatus" defaultValue={booking.insuranceRefund?.status ?? ''} required><option value="" disabled>Choose status</option><option value="refunded">Refunded</option><option value="not-refunded">Not refunded</option></select></label><small>Records the outcome. Management handles payment transactions.</small></OperationForm></details>}
    </section>
    <details className="panel"><summary>Equipment &amp; completed steps</summary>
      <ul className="ops-list">{hold?.items.map(row => <li key={row.sku}>{stockName(row.sku)} <strong>× {row.quantity}</strong></li>)}</ul>
      {!hold && <ul className="ops-list">{booking.chosen?.map((name,index) => <li key={index}>{name}</li>)}</ul>}
      <ol className="booking-visit">{Object.entries(onsiteLabels).map(([key,label]) => {const evidence=booking.visit?.[key as keyof typeof onsiteLabels];return <li key={key} data-done={Boolean(evidence)}><strong>{label}</strong><span>{evidence ? `${formatQatarDateTime(evidence.at)} · ${evidence.actor}` : 'Pending'}</span>{evidence && gallery(evidence,`${label} photos`)}</li>;})}</ol>
    </details>
    <section className="panel"><h2>Remarks &amp; item reports</h2><OperationForm id={randomUUID()} version={version} bookingId={booking.id} operation="remark" label="Save remark"><label className="field">Note<textarea name="remark" rows={3} maxLength={1500} placeholder="Damage, additional items or other event remarks" /></label><PhotoField multiple label="Attach photos (optional)" /></OperationForm>
      <ul className="ops-list">{booking.remarks?.slice().reverse().map(remark => <li key={remark.id}><p>{remark.text}</p><small>{remark.actor} · {formatQatarDateTime(remark.at)}</small>{gallery(remark,'Remark photos')}</li>)}</ul>
    </section>
  </div>;
}
