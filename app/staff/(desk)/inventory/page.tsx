import { randomUUID } from 'node:crypto';
import { ADDONS, GAMES } from '../../../../lib/domain/catalog';
import { emptyOperations } from '../../../../lib/operations/model';
import { availableStock } from '../../../../lib/operations/stock';
import { loadStaffDesk } from '../actions';
import { OperationForm } from '../operation-form';

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ view?: string; source?: string }> }) {
  const { state } = await loadStaffDesk();
  const ops = state.operations ?? emptyOperations();
  const { view, source } = await searchParams;
  const selected = source ?? '';
  const now = Date.now();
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
    <div className="staff-page-title"><h1>{view === 'low' ? 'Low consumable stock' : 'Inventory'}</h1><p>Equipment, supplies, stock movements and package mappings.</p></div>
    {view === 'low' && <a className="crumb" href="/staff/inventory">Show all stock</a>}
    <section className="panel"><h2>Stock items</h2>
      <div className="table-wrap"><table className="table"><thead><tr><th>SKU</th><th>Item</th><th>Type</th><th>On hand</th><th>Available now</th><th>Low threshold</th></tr></thead><tbody>
        {rows.map(item => <tr key={item.sku}><td>{item.sku}</td><td>{item.name}</td><td className="ops-phase">{item.kind}</td><td>{item.quantity}</td><td>{Math.max(0, availableStock(ops,item,now,now + 1,now))}</td><td>{item.low}</td></tr>)}
      </tbody></table></div>
      {!rows.length && <p className="empty">{view === 'low' ? 'No supplies below their threshold.' : 'Add stock items to start tracking quantities.'}</p>}
    </section>
    <div className="ops-grid">
      <section className="panel"><h2>Add or edit a stock item</h2>
        <OperationForm id={randomUUID()} operation="stock" label="Save item"><div className="field-grid">
          <label className="field">SKU<input name="sku" required maxLength={32} placeholder="SLIDE-01" /></label>
          <label className="field">Name<input name="name" required maxLength={100} /></label>
          <label className="field">Type<select name="kind"><option value="equipment">Reusable equipment</option><option value="consumable">Consumable supply</option></select></label>
          <label className="field">Low-stock threshold<input name="low" type="number" min={0} defaultValue={0} required /></label>
        </div></OperationForm>
      </section>
      <section className="panel"><h2>Receive or adjust stock</h2>
        <OperationForm id={randomUUID()} operation="movement" label="Record movement"><div className="field-grid">
          <label className="field">Stock item<select name="sku" required><option value="">Choose SKU</option>{ops.stock.map(item => <option key={item.sku} value={item.sku}>{item.sku} · {item.name}</option>)}</select></label>
          <label className="field">Quantity change<input name="quantity" type="number" required placeholder="+5 or -2" /></label>
          <label className="field full">Reason<input name="reason" required maxLength={160} /></label>
          <label className="field full">Booking reference (optional)<input name="bookingId" maxLength={13} /></label>
        </div></OperationForm>
      </section>
      <section className="panel"><h2>Package and item mappings</h2>
        <p>Map each selection to the stock it uses. Package mappings cover extras beyond the included items. Save an empty mapping for a service with no tracked stock.</p>
        <form className="ops-form" action="/staff/inventory"><label className="field">Select a package or item<select name="source" defaultValue={selected} required><option value="">Choose a mapping</option>{sources.map(([key, label]) => <option key={key} value={key}>{label}{ops.recipes[key!] ? ' ✓' : ''}</option>)}</select></label><button className="button small light" type="submit">Open mapping</button></form>
        {sources.some(([key]) => key === selected) && <OperationForm key={selected} id={randomUUID()} operation="recipe" label="Save mapping"><input type="hidden" name="source" value={selected} /><label className="field">Stock lines, one SKU and quantity per line<textarea name="quantities" rows={4} placeholder="SLIDE-01, 1" defaultValue={ops.recipes[selected]?.map(row => `${row.sku}, ${row.quantity}`).join('\n')} /></label></OperationForm>}
      </section>
      <section className="panel"><h2>Reservation buffers</h2>
        <OperationForm id={randomUUID()} operation="buffers" label="Save buffers"><div className="field-grid">
          <label className="field">Setup before delivery (minutes)<input name="setup" type="number" min={0} max={1440} required defaultValue={ops.setup} /></label>
          <label className="field">Turnaround after return (minutes)<input name="turnaround" type="number" min={0} max={1440} required defaultValue={ops.turnaround} /></label>
        </div></OperationForm>
      </section>
      <section className="panel"><h2>Damaged or missing equipment</h2>
        {!ops.exceptions.some(issue => !issue.resolved) && <p className="empty">No open equipment issues.</p>}
        {ops.exceptions.filter(issue => !issue.resolved).map(issue => <details className="ops-ledger" key={issue.id}><summary>{issue.sku} × {issue.quantity} · {issue.kind}</summary>
          <a href={`/staff/bookings/${issue.bookingId}`}>{issue.bookingId}</a>
          <OperationForm id={randomUUID()} operation="resolve" label="Resolve issue"><input type="hidden" name="exceptionId" value={issue.id} /><label className="field">Resolution<select name="resolution"><option value="ready">Return to rentable stock</option><option value="retire">Remove from stock permanently</option></select></label><label className="field">Reason<input name="reason" required maxLength={160} /></label></OperationForm>
        </details>)}
      </section>
      <section className="panel"><h2>Stock movement history</h2>
        <ul className="ops-list">{ops.movements.slice().reverse().map((row,index) => <li key={index}><strong>{row.sku} · {row.quantity > 0 ? '+' : ''}{row.quantity}</strong> · {row.reason}<br /><small>{row.actor} · {new Date(row.at).toLocaleString('en-GB', { timeZone: 'Asia/Qatar' })}</small>{row.bookingId && <> · <a href={`/staff/bookings/${row.bookingId}`}>{row.bookingId}</a></>}</li>)}</ul>
      </section>
    </div>
  </div>;
}
