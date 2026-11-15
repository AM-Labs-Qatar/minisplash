import { randomUUID } from 'node:crypto';
import { CUSTOM } from '../../../../lib/domain/catalog';
import { emptyOperations } from '../../../../lib/operations/model';
import { inventoryCategories } from '../../../../lib/operations/inventory-categories';
import { availableStock } from '../../../../lib/operations/stock';
import { loadStaffDesk } from '../actions';
import { OperationForm } from '../operation-form';
import { InventoryUsage } from './usage';
import { StockCounts } from './stock-counts';

const seatingNames = new Set(CUSTOM.seating.map(item => item.name));
const itemLabel = (name: string) => seatingNames.has(name) ? `Tables & chairs for ${name}` : name;

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ view?: string; section?: string; edit?: string; add?: string; mapping?: string; from?: string; to?: string; usage?: string }> }) {
  const { state, version } = await loadStaffDesk();
  const ops = state.operations ?? emptyOperations();
  const filters = await searchParams;
  const { view, edit, add, mapping } = filters;
  const editing = ops.stock.find(item => item.sku === edit);
  const section = filters.section ?? (mapping ? 'mappings' : 'stock');
  const base = view === 'low' ? '/staff/inventory?view=low' : '/staff/inventory';
  const separator = view === 'low' ? '&' : '?';
  const now = Date.now();
  const sections = [['stock', 'Stock'], ['usage', 'Usage'], ['mappings', 'Mappings'], ['issues', 'Damage & loss'], ['history', 'History'], ['settings', 'Settings']] as const;
  const active = sections.some(([id]) => id === section) ? section : 'stock';
  const available = (item: (typeof ops.stock)[number]) => availableStock(ops, item, now, now + 1, now);
  const rows = ops.stock
    .filter(item => view !== 'low' || (item.kind === 'consumable' && available(item) <= item.low))
    .sort((a, b) => itemLabel(a.name).localeCompare(itemLabel(b.name), undefined, { numeric: true }));
  const stockBySku = new Map(ops.stock.map(item => [item.sku, itemLabel(item.name)]));
  const packageNames = new Map(state.packages.map(pkg => [pkg.id, pkg.name]));
  const mappingName = (key: string) => key.startsWith('package:')
    ? (packageNames.get(key.slice(8)) ?? key.slice(8)) + ' · setup supplies'
    : itemLabel(key.slice(5));
  return <div className="operations-desk">
    <div className="staff-page-title inventory-stock-heading">
      <h1>{view === 'low' && active === 'stock' ? 'Supplies running low' : 'Inventory'}</h1>
      <a className="button small light" href="/staff/inventory/export" download>Export Excel</a>
    </div>
    <nav className="inventory-jump inventory-tabs" aria-label="Inventory sections">{sections.map(([id, label]) => <a key={id} aria-current={active === id ? 'page' : undefined} href={id === 'stock' ? '/staff/inventory' : `/staff/inventory?section=${id}`}>{label}</a>)}</nav>
    {view === 'low' && active === 'stock' && <a className="crumb" href="/staff/inventory">Show all stock</a>}
    {active === 'stock' && !ops.workbookUsage && <details className="panel inventory-section">
      <summary>Import Mini Splash workbook</summary>
      <p>Bring in the workbook’s usable stock and past usage. Counts already recorded in the dashboard are kept.</p>
      <OperationForm version={version} id={randomUUID()} operation="import-workbook" label="Import stock and history" />
    </details>}
    {active === 'stock' && <section id="stock-items" className="panel inventory-section">
      <div className="inventory-stock-heading"><h2>Stock counts</h2><a className="button small dark" href={`${base}${separator}add=1#stock-editor`}>Add stock</a></div>
      {(editing || add === '1') && <div id="stock-editor" className="inventory-editor">
        <h3>{editing ? `Edit ${itemLabel(editing.name)}` : 'Add a stock item'}</h3>
        <OperationForm version={version} key={editing?.sku ?? 'add'} id={randomUUID()} operation="stock-details" label={editing ? 'Save changes' : 'Add item'}>
          {editing && <input type="hidden" name="originalSku" value={editing.sku} />}
          <div className="field-grid">
            <label className="field">Item name<input name="name" required maxLength={100} defaultValue={editing?.name} /></label>
            <label className="field">SKU<input name="sku" required maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9_\-]{0,31}" defaultValue={editing?.sku} /></label>
            <label className="field">Type<select name="kind" defaultValue={editing?.kind ?? 'equipment'}><option value="equipment">Reusable equipment</option><option value="consumable">Supply</option></select></label>
            <label className="field">Low stock alert at<input type="number" name="low" min={0} max={1000000} required defaultValue={editing?.low ?? 0} /></label>
            {!editing && <label className="field">Starting stock count<input type="number" name="openingCount" min={0} max={1000000} required defaultValue={0} /></label>}
          </div>
          <a href={`${base}#stock-items`}>Cancel</a>
        </OperationForm>
      </div>}
      <StockCounts low={view === 'low'} rows={rows.map(item => {
        const name = itemLabel(item.name);
        const categories = inventoryCategories(item);
        return {
          sku: item.sku,
          categories,
          searchText: `${name} ${item.sku} ${item.workbook?.category ?? ''}`.toLowerCase(),
          cells: <>
            <th scope="row">{name}<small>{item.sku} · {item.kind === 'equipment' ? 'Reusable' : 'Supply'}</small><small>{categories.join(' · ')}</small>
              {item.workbook && <details><summary>Workbook details</summary><small>{item.workbook.category} · Listed: {item.workbook.listed} · {item.workbook.condition}</small>{item.workbook.notes && <small>{item.workbook.notes}</small>}</details>}
            </th>
            <td>{Math.max(0, available(item))}</td>
            <td><div className="inventory-item-actions"><OperationForm version={version} key={item.quantity} id={randomUUID()} operation="count" label="Save">
              <input type="hidden" name="sku" value={item.sku} />
              <input type="hidden" name="expected" value={item.quantity} />
              <input aria-label={`Stock count for ${name}, ${item.sku}`} name="quantity" type="number" inputMode="numeric" step={1} min={0} max={1000000} defaultValue={item.quantity} required />
            </OperationForm>
              <a className="button small light" aria-label={`Edit ${name}`} href={`${base}${separator}edit=${encodeURIComponent(item.sku)}#stock-editor`}>Edit</a>
            </div></td>
          </>,
        };
      })} />
      <p><strong>Stock count</strong> is how many units you track for bookings. Workbook opening counts exclude retired and damaged units. <strong>Free now</strong> is how many are free to use right now.</p>
    </section>}
    {active === 'mappings' && <section id="stock-mappings" className="panel inventory-section">
      <div className="inventory-stock-heading"><h2>What bookings use</h2><a className="button small light" href="/staff/packages#stock-mappings">Edit mappings</a></div>
      <div className="table-wrap inventory-report"><table className="table"><thead><tr><th>Package item or add-on</th><th>Items needed</th></tr></thead><tbody>
        {Object.entries(ops.recipes).sort(([a], [b]) => mappingName(a).localeCompare(mappingName(b))).map(([key, parts]) => <tr key={key}>
          <th scope="row">{mappingName(key)}</th>
          <td>{parts.length ? parts.map(({ sku, quantity }) => <div key={sku}>{quantity} × {stockBySku.get(sku) ?? sku} <small>({sku})</small></div>) : 'No stock required'}</td>
        </tr>)}
      </tbody></table></div>
    </section>}
    {active === 'usage' && <InventoryUsage ops={ops} bookings={state.bookings} filters={filters} />}
    {active === 'settings' && <section id="reservation-buffers" className="panel inventory-section"><h2>Setup &amp; cleaning time</h2>
        <p>Equipment is held before delivery for setup and after return for cleaning and checks.</p>
        <OperationForm version={version} id={randomUUID()} operation="buffers" label="Save times"><div className="field-grid">
          <label className="field">Setup before delivery (minutes)<input name="setup" type="number" min={0} max={1440} required defaultValue={ops.setup} /></label>
          <label className="field">Cleaning after return (minutes)<input name="turnaround" type="number" min={0} max={1440} required defaultValue={ops.turnaround} /></label>
        </div></OperationForm>
      </section>}
      {active === 'issues' && <section id="stock-issues" className="panel inventory-section"><h2>Damaged or missing equipment</h2>
        {!ops.exceptions.some(issue => !issue.resolved) && <p className="empty">No damaged or missing equipment.</p>}
        {ops.exceptions.filter(issue => !issue.resolved).map(issue => <details className="ops-ledger" key={issue.id}><summary>{stockBySku.get(issue.sku) ?? issue.sku} × {issue.quantity} · {issue.kind}</summary>
          <a href={`/staff/bookings/${issue.bookingId}`}>{issue.bookingId}</a>
          <OperationForm version={version} id={randomUUID()} operation="resolve" label="Resolve issue"><input type="hidden" name="exceptionId" value={issue.id} /><label className="field">What should happen?<select name="resolution"><option value="ready">Make available again</option><option value="retire">Remove from stock permanently</option></select></label><label className="field">Reason<input name="reason" required maxLength={160} /></label></OperationForm>
        </details>)}
      </section>}
      {active === 'history' && <section id="stock-history" className="panel inventory-section"><h2>Stock history</h2>
        {!ops.movements.length && <p className="empty">No stock changes recorded yet.</p>}
        <ul className="ops-list inventory-report">{ops.movements.slice().reverse().map((row,index) => <li key={index}><strong>{stockBySku.get(row.sku) ?? row.sku} · {row.quantity > 0 ? '+' : ''}{row.quantity}</strong> · {row.reason}<br /><small>{row.actor} · {new Date(row.at).toLocaleString('en-GB', { timeZone: 'Asia/Qatar' })}</small>{row.bookingId && <> · <a href={`/staff/bookings/${row.bookingId}`}>{row.bookingId}</a></>}</li>)}</ul>
      </section>}
  </div>;
}
