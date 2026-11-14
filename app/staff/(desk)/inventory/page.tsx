import { randomUUID } from 'node:crypto';
import { ADDONS, GAMES } from '../../../../lib/domain/catalog';
import { emptyOperations } from '../../../../lib/operations/model';
import { availableStock } from '../../../../lib/operations/stock';
import { loadStaffDesk } from '../actions';
import { OperationForm } from '../operation-form';
import { MappingFields } from './mapping-fields';

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ view?: string; source?: string; sku?: string; edit?: string }> }) {
  const { state } = await loadStaffDesk();
  const ops = state.operations ?? emptyOperations();
  const { view, source, sku, edit } = await searchParams;
  const selected = source ?? '';
  const now = Date.now();
  const editing = ops.stock.find(item => item.sku === edit);
  const movementSku = ops.stock.some(item => item.sku === sku) ? sku : '';
  const sections = [ ['stock-items', 'Stock items'], ['add-item', 'Register item'], ['stock-movement', 'Receive or adjust'], ['stock-mappings', 'Mappings'], ['reservation-buffers', 'Buffers'], ['stock-issues', 'Equipment issues'], ['stock-history', 'History'] ] as const;
  const itemNames = new Set([
    ...ADDONS.map(item => item.name), ...GAMES,
    ...state.packages.flatMap(pkg => [...pkg.fixed, ...pkg.groups.flatMap(group => group.options)]),
    ...[...state.custom.basics, ...state.custom.features, ...state.custom.seating].map(item => item.name),
    ...state.bookings.flatMap(booking => booking.inventorySources?.map(row => row.key.slice(5)) ?? []),
    'Chair Only',
  ]);
  const sources = [...state.packages.map(pkg => [`package:${pkg.id}`, `${pkg.name} · package extras`]), ...[...itemNames].sort().map(name => [`item:${name}`, name])];
  const rows = ops.stock.filter(item => view !== 'low' || (item.kind === 'consumable' && availableStock(ops,item,now,now + 1,now) <= item.low));
  return <div className="operations-desk">
    <div className="staff-page-title"><h1>{view === 'low' ? 'Low consumable stock' : 'Inventory'}</h1><p>Register items, record quantities, then link them to bookings.</p></div>
    {view === 'low' && <a className="crumb" href="/staff/inventory">Show all stock</a>}
    <nav className="inventory-jump" aria-label="Inventory sections">{sections.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}</nav>
    <section id="stock-items" className="panel inventory-section"><h2>Stock items</h2>
      <p>On hand is the recorded stock count, including units reserved or awaiting inspection. Available now subtracts holds and unresolved equipment issues. Future availability is checked against the booking’s schedule.</p>
      <div className="table-wrap"><table className="table"><thead><tr><th>SKU</th><th>Item</th><th>Type</th><th>On hand</th><th>Available now</th><th>Low threshold</th><th scope="col">Actions</th></tr></thead><tbody>
        {rows.map(item => <tr key={item.sku}><td>{item.sku}</td><td>{item.name}</td><td className="ops-phase">{item.kind}</td><td>{item.quantity}</td><td>{Math.max(0, availableStock(ops,item,now,now + 1,now))}</td><td>{item.kind === 'consumable' ? item.low : '—'}</td><td><div className="inventory-row-links"><a href={`/staff/inventory?edit=${encodeURIComponent(item.sku)}#add-item`}>Edit</a><a href={`/staff/inventory?sku=${encodeURIComponent(item.sku)}#stock-movement`}>Adjust</a></div></td></tr>)}
      </tbody></table></div>
      {!rows.length && <p className="empty">{view === 'low' ? 'No supplies below their threshold.' : 'Register an item below, then record its opening quantity under Receive or adjust stock.'}</p>}
    </section>
    <div className="ops-grid">
      <section id="add-item" className="panel inventory-section"><h2>{editing ? `Edit ${editing.sku}` : 'Register a stock item'}</h2>
        <p>Use one SKU per interchangeable item type. Register reusable equipment such as slides, or consumables such as wipes. New items start at zero.</p>
        {editing && <a href="/staff/inventory#add-item">Register a new item</a>}
        <OperationForm key={editing?.sku ?? "new-item"} id={randomUUID()} operation="stock" label={editing ? "Save item changes" : "Register item"}><div className="field-grid">
          <label className="field">SKU<input name="sku" required maxLength={32} placeholder="SLIDE-01" defaultValue={editing?.sku} readOnly={Boolean(editing)} /></label>
          <label className="field">Name<input name="name" required maxLength={100} defaultValue={editing?.name} /></label>
          <label className="field">Type<select name="kind" defaultValue={editing?.kind ?? "equipment"}><option value="equipment">Reusable equipment</option><option value="consumable">Consumable supply</option></select></label>
          <label className="field">Low-stock threshold<input name="low" type="number" min={0} defaultValue={editing?.low ?? 0} required /></label>
        </div></OperationForm>
      </section>
      <section id="stock-movement" className="panel inventory-section"><h2>Receive or adjust stock</h2>
        <p>Enter a positive change for opening stock or deliveries and a negative change for a count correction. Supplies used on a booking are deducted when it is marked delivered.</p>
        {ops.stock.length === 0 ? <a href="#add-item">Register an item first</a> :
        <OperationForm key={movementSku} id={randomUUID()} operation="movement" label="Record movement"><div className="field-grid">
          <label className="field">Stock item<select name="sku" required defaultValue={movementSku}><option value="">Choose SKU</option>{ops.stock.map(item => <option key={item.sku} value={item.sku}>{item.sku} · {item.name}</option>)}</select></label>
          <label className="field">Quantity change<input name="quantity" type="number" required placeholder="+5 or -2" /></label>
          <label className="field full">Reason<input name="reason" required maxLength={160} /></label>
          <label className="field full">Booking reference (optional)<input name="bookingId" maxLength={13} /></label>
        </div></OperationForm>}
      </section>
      <section id="stock-mappings" className="panel inventory-section"><h2>Package and item mappings</h2>
        <p>Choose a customer-facing item or add-on, then select the stock it uses. Use a package mapping for extra stock shared by the whole package. Save an empty mapping for a service with no tracked stock.</p>
        <form className="ops-form" action="/staff/inventory#stock-mappings"><label className="field">Select a package or item<select name="source" defaultValue={selected} required><option value="">Choose a mapping</option>{sources.map(([key, label]) => <option key={key} value={key}>{label}{ops.recipes[key!] ? ' ✓' : ''}</option>)}</select></label><button className="button small light" type="submit">Open mapping</button></form>
        {sources.some(([key]) => key === selected) && <OperationForm key={`${selected}:${JSON.stringify(ops.recipes[selected])}`} id={randomUUID()} operation="recipe" label="Save mapping">
          <input type="hidden" name="source" value={selected} />
          <MappingFields stock={ops.stock} quantities={ops.recipes[selected] ?? []} />
        </OperationForm>}
      </section>
      <section id="reservation-buffers" className="panel inventory-section"><h2>Reservation buffers</h2>
        <p>Allow extra time before delivery for setup and after return for cleaning or checks. Staff can set these times in minutes.</p>
        <OperationForm id={randomUUID()} operation="buffers" label="Save buffers"><div className="field-grid">
          <label className="field">Setup before delivery (minutes)<input name="setup" type="number" min={0} max={1440} required defaultValue={ops.setup} /></label>
          <label className="field">Turnaround after return (minutes)<input name="turnaround" type="number" min={0} max={1440} required defaultValue={ops.turnaround} /></label>
        </div></OperationForm>
      </section>
      <section id="stock-issues" className="panel inventory-section"><h2>Damaged or missing equipment</h2>
        <p>Items flagged during return inspection stay out of available stock until staff record a resolution.</p>
        {!ops.exceptions.some(issue => !issue.resolved) && <p className="empty">No open equipment issues.</p>}
        {ops.exceptions.filter(issue => !issue.resolved).map(issue => <details className="ops-ledger" key={issue.id}><summary>{issue.sku} × {issue.quantity} · {issue.kind}</summary>
          <a href={`/staff/bookings/${issue.bookingId}`}>{issue.bookingId}</a>
          <OperationForm id={randomUUID()} operation="resolve" label="Resolve issue"><input type="hidden" name="exceptionId" value={issue.id} /><label className="field">Resolution<select name="resolution"><option value="ready">Return to rentable stock</option><option value="retire">Remove from stock permanently</option></select></label><label className="field">Reason<input name="reason" required maxLength={160} /></label></OperationForm>
        </details>)}
      </section>
      <section id="stock-history" className="panel inventory-section"><h2>Stock movement history</h2>
        <p>Review quantity changes, reasons, timestamps and any linked bookings.</p>
        {!ops.movements.length && <p className="empty">No stock movements recorded yet.</p>}
        <ul className="ops-list">{ops.movements.slice().reverse().map((row,index) => <li key={index}><strong>{row.sku} · {row.quantity > 0 ? '+' : ''}{row.quantity}</strong> · {row.reason}<br /><small>{row.actor} · {new Date(row.at).toLocaleString('en-GB', { timeZone: 'Asia/Qatar' })}</small>{row.bookingId && <> · <a href={`/staff/bookings/${row.bookingId}`}>{row.bookingId}</a></>}</li>)}</ul>
      </section>
    </div>
  </div>;
}
