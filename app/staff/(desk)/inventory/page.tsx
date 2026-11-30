import { redirect } from 'next/navigation';
import { requireOperationsStaff } from '../../../../lib/operations/access';
import { randomUUID } from 'node:crypto';
import { chairOptionLabel, chairOptionQuantity } from '../../../../lib/domain/catalog';
import { formatQatarDateTime } from '../../../../lib/domain/qatar-time';
import { emptyOperations } from '../../../../lib/operations/model';
import { inventoryCategories } from '../../../../lib/operations/inventory-categories';
import { availableStock } from '../../../../lib/operations/stock';
import { loadStaffDesk } from '../actions';
import { OperationForm } from '../operation-form';
import { InventoryUsage } from './usage';
import { ConditionFields } from './condition-fields';
import { StockCounts } from './stock-counts';
import { hasLowStockAlert } from '../../../../lib/operations/model';
import { StockEditor } from './stock-editor';

const itemLabel = (name: string) => name === 'Bubble/Foam Liquid' ? 'Bubble/Foam Liquid (legacy)' : chairOptionLabel(name);

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ view?: string; section?: string; condition?: string; sku?: string; edit?: string; add?: string; mapping?: string; from?: string; to?: string; usage?: string; item?: string }> }) {
  const { store, principal } = await requireOperationsStaff();
  if (principal.role === 'event-supervisor') redirect('/staff/schedule');
  const { state, version } = await store.load();
  const ops = state.operations ?? emptyOperations();
  const filters = await searchParams;
  const { view, mapping, item = '' } = filters;
  const terms = item.trim().toLowerCase().split(/\s+/);
  const matchesItem = (text: string) => terms.every(term => text.toLowerCase().includes(term));
  const focusedStock = ops.stock.find(item => item.sku === filters.sku);
  const section = filters.section ?? (mapping ? 'mappings' : 'stock');
  const now = Date.now();
  const sections = [['stock', 'Stock'], ['usage', 'Usage'], ['mappings', 'Mappings'], ['issues', 'Item condition'], ['history', 'History'], ['settings', 'Booking buffers']] as const;
  const active = sections.some(([id]) => id === section) ? section : 'stock';
  const available = (item: (typeof ops.stock)[number]) => availableStock(ops, item, now, now + 1, now);
  const rows = ops.stock
    .filter(stock => matchesItem(stock.name + " " + stock.sku))
    .filter(item => !focusedStock || item.sku === focusedStock.sku)
    .filter(item => active !== 'stock' || (view === 'archived' ? item.archived : !item.archived))
    .filter(item => view !== 'low' || hasLowStockAlert(item, available(item)))
    .sort((a, b) => itemLabel(a.name).localeCompare(itemLabel(b.name), undefined, { numeric: true }));
  const stockSkus = ops.stock.map(item => item.sku.toUpperCase());
  const stockBySku = new Map(ops.stock.map(item => [item.sku, itemLabel(item.name)]));
  const packageNames = new Map(state.packages.map(pkg => [pkg.id, pkg.name]));
  const mappingName = (key: string) => key.startsWith('package:')
    ? (packageNames.get(key.slice(8)) ?? key.slice(8)) + ' · setup supplies'
    : itemLabel(key.slice(5));
  const conditionFilters = [['all', 'All'], ['ready', 'Ready'], ['damaged', 'Damaged'], ['repair', 'In repair'], ['retired', 'Retired'], ['missing', 'Missing']] as const;
  const conditionFilter = conditionFilters.find(([key]) => key === filters.condition)?.[0] ?? 'all';
  const openIssues = ops.exceptions.filter(issue => !issue.resolved && matchesItem((stockBySku.get(issue.sku) ?? "") + " " + issue.sku));
  const conditionRows = rows.map(item => {
    const issues = openIssues.filter(issue => issue.sku === item.sku);
    const damagedAtReturn = issues.filter(issue => issue.kind === 'damaged').reduce((sum, issue) => sum + issue.quantity, 0);
    const missing = issues.filter(issue => issue.kind === 'missing').reduce((sum, issue) => sum + issue.quantity, 0);
    const counts = item.conditionCounts ?? { damaged: 0, repair: 0, retired: 0 };
    const held = damagedAtReturn + missing;
    const ready = Math.max(0, item.quantity - held - counts.damaged - counts.repair - counts.retired);
    return { item, counts, held, totals: { ready, damaged: counts.damaged + damagedAtReturn, repair: counts.repair, retired: counts.retired, missing } };
  }).filter(row => conditionFilter === 'all' || row.totals[conditionFilter] > 0);
  return <div className="operations-desk inventory-desk">
    <div className="staff-page-title inventory-stock-heading">
      <h1>{view === 'low' && active === 'stock' ? 'Supplies running low' : 'Inventory'}</h1>
      <a className="button small light" href="/staff/inventory/export" download>Export Excel</a>
    </div>
    <nav className="inventory-jump inventory-tabs" aria-label="Inventory sections">{sections.map(([id, label]) => <a key={id} aria-current={active === id ? 'page' : undefined} href={id === 'stock' ? '/staff/inventory' : `/staff/inventory?section=${id}`}>{label}</a>)}</nav>
    {focusedStock && <p><a href={active === 'issues' ? '/staff/inventory?section=issues' : '/staff/inventory'}>Show all items</a> · {itemLabel(focusedStock.name)}</p>}
    {view === 'low' && active === 'stock'  && <a className="crumb" href="/staff/inventory">Show all stock</a>}
    {active === 'stock' && !ops.workbookInventoryV2 && <details className="panel inventory-section">
      <summary>{ops.workbookUsage ? 'Apply workbook stock correction' : 'Import Mini Splash workbook'}</summary>
      <p>Bring in the workbook’s usable stock and past usage. Counts already recorded in the dashboard are kept.</p>
      <OperationForm version={version} id={randomUUID()} operation="import-workbook" label="Import stock and history" />
    </details>}
    {active === 'stock' && <section id="stock-items" className="panel inventory-section">
      <div className="inventory-stock-heading"><h2>{view === 'archived' ? 'Archived items' : 'Stock counts'}</h2><a className="button small light" href={view === 'archived' ? '/staff/inventory' : '/staff/inventory?view=archived'}>{view === 'archived' ? 'Active stock' : 'Archived items'}</a><StockEditor version={version} existingSkus={stockSkus} title="Add stock" trigger="Add stock" /></div>
      <StockCounts low={view === 'low'} rows={rows.map(item => {
        const name = itemLabel(item.name);
        const categories = inventoryCategories(item);
        return {
          sku: item.sku,
          categories,
          searchText: `${name} ${item.sku} ${item.workbook?.category ?? ''}`.toLowerCase(),
          cells: <>
            <th scope="row" role="rowheader">
              <span className="inventory-item">
                <span className="cell-primary">{name}</span>
                <span className="cell-secondary">{item.sku}, {item.kind === 'equipment' ? 'Reusable' : 'Supply'}</span>
              </span>
              <span className="inventory-badges">{categories.map(category => <span key={category} className="inventory-category" data-category={category}>{category}</span>)}</span>
            </th>
            <td className="inventory-free-cell" role="cell"><span className="inventory-mobile-label">Free now</span>{Math.max(0, available(item))}</td>
            <td className="inventory-total-cell" role="cell"><span className="inventory-mobile-label">Total stock</span><div className="inventory-item-actions">{chairOptionQuantity(item.name) ? <small>{item.quantity} · Use Chair Only</small> : <>
              <OperationForm version={version} key={item.quantity} id={randomUUID()} operation="count" label="Save">
              <input type="hidden" name="sku" value={item.sku} />
              <input type="hidden" name="expected" value={item.quantity} />
              <input aria-label={`Stock count for ${name}, ${item.sku}`} name="quantity" type="number" inputMode="numeric" step={1} min={0} max={1000000} defaultValue={item.quantity} required />
            </OperationForm>
              <StockEditor version={version} existingSkus={stockSkus} title={`Edit ${name}`} trigger={item.archived ? "Edit / restore" : "Edit / archive"} item={{ sku: item.sku, name: item.name, kind: item.kind, low: item.low, lowStockAlerts: item.lowStockAlerts, archived: item.archived, imageUrl: item.imageUrl, workbook: item.workbook }} />
              </>}
            </div></td>
          </>,
        };
      })} />
      <p><strong>Total stock</strong> includes damaged, in-repair and retired units. <strong>Free now</strong> counts units available to use now.</p>
    </section>}
    {active === 'mappings' && <section id="stock-mappings" className="panel inventory-section">
      <div className="inventory-stock-heading"><h2>What bookings use</h2><a className="button small light" href="/staff/packages#stock-mappings">Edit mappings</a></div>
      <div className="table-wrap inventory-report"><table className="table inventory-mapping-table"><thead><tr><th>Package item or add-on</th><th>Items needed</th></tr></thead><tbody>
        {Object.entries(ops.recipes).sort(([a], [b]) => mappingName(a).localeCompare(mappingName(b))).map(([key, parts]) => <tr key={key}>
          <th scope="row">{mappingName(key)}</th>
          <td>{parts.length ? parts.map(({ sku, quantity }) => <div key={sku}>{quantity} × {stockBySku.get(sku) ?? sku} <small>({sku})</small></div>) : 'No stock required'}</td>
        </tr>)}
      </tbody></table></div>
    </section>}
    {active === 'usage' && <InventoryUsage ops={ops} bookings={state.bookings} filters={filters} />}
    {active === 'settings' && <section id="reservation-buffers" className="panel inventory-section"><h2>Booking buffers</h2>
        <p>These buffers keep equipment reserved around a booking so another party can’t book it while it’s being prepared or cleaned.</p>
        <OperationForm version={version} id={randomUUID()} operation="buffers" label="Save times"><div className="field-grid">
          <label className="field">Hold before delivery (minutes)<input name="setup" type="number" min={0} max={1440} required defaultValue={ops.setup} /></label>
          <label className="field">Hold after return (minutes)<input name="turnaround" type="number" min={0} max={1440} required defaultValue={ops.turnaround} /></label>
        </div></OperationForm>
      </section>}
      {(active === 'issues' || active === 'history') && <form action="/staff/inventory" className="inventory-filters">
        <input type="hidden" name="section" value={active} />
        {active === 'issues' && <input type="hidden" name="condition" value={conditionFilter} />}
        <label className="field inventory-filters-search">Search items<input name="item" type="search" defaultValue={item} placeholder="Item name or SKU" /></label>
        <button className="button small dark" type="submit">Search</button>
      </form>}
      {active === 'issues' && <section id="stock-issues" className="panel inventory-section"><h2>Equipment condition</h2>
        <p><strong>Ready</strong> means usable. <strong>Free now</strong> also accounts for units already reserved or out on a booking.</p>
        <nav className="inventory-jump inventory-tabs" aria-label="Filter by condition">
          {conditionFilters.map(([key, label]) => <a key={key} aria-current={conditionFilter === key ? 'page' : undefined}
            href={`/staff/inventory?section=issues&condition=${key}&item=${encodeURIComponent(item)}`}>{label}</a>)}
        </nav>
        <div className="inventory-report">
          {conditionRows.map(({ item, counts, held, totals }) =>
            <details className="ops-ledger" key={item.sku} open={focusedStock?.sku === item.sku || undefined}>
              <summary>{itemLabel(item.name)} <small>· {item.quantity} total · {Math.max(0, available(item))} free now</small>
                <span className="inventory-badges">{conditionFilters.slice(1).map(([key, label]) =>
                  key !== 'all' && (key !== 'missing' || totals.missing > 0) &&
                  <span className="inventory-category" data-condition={key} key={key}>{totals[key]} {label}</span>
                )}</span>
              </summary>
              <OperationForm version={version} id={randomUUID()} operation="condition" label="Save condition">
                <input type="hidden" name="sku" value={item.sku} />
                {!!held && <p>{held} held for return reports. Resolve those in the section below.</p>}
                <ConditionFields key={`${item.sku}:${version}`} total={item.quantity} held={held} initial={counts} />
              </OperationForm>
            </details>
          )}
          {conditionRows.length === 0 && <p className="empty">No stock under this condition.</p>}
        </div>
        <h3>Items flagged after a booking</h3>
        <p>Units reported damaged or missing after a booking stay unavailable until staff resolve the report here. Open a report to see its booking and choose what happens to the units.</p>
        {!openIssues.length && <p className="empty">No open return reports.</p>}
        {openIssues.map(issue => <details className="ops-ledger" key={issue.id}><summary>{stockBySku.get(issue.sku) ?? issue.sku} × {issue.quantity} · {issue.kind}</summary>
          <a href={`/staff/bookings/${issue.bookingId}`}>{issue.bookingId}</a>
          <OperationForm version={version} id={randomUUID()} operation="resolve" label="Resolve issue"><input type="hidden" name="exceptionId" value={issue.id} /><label className="field">What should happen?<select name="resolution"><option value="ready">Make available again</option><option value="retire">{issue.kind === 'damaged' ? 'Retire and keep in stock' : 'Remove missing units from stock'}</option></select></label><label className="field">Reason<input name="reason" required maxLength={160} /></label></OperationForm>
        </details>)}
      </section>}
      {active === 'history' && <section id="stock-history" className="panel inventory-section"><h2>Stock history</h2>
        {!ops.movements.length && <p className="empty">No stock changes recorded yet.</p>}
        <ul className="ops-list inventory-report">{ops.movements.filter(row => matchesItem((stockBySku.get(row.sku) ?? "") + " " + row.sku)).reverse().map((row,index) => <li key={index}><strong>{stockBySku.get(row.sku) ?? row.sku} · {row.quantity > 0 ? '+' : ''}{row.quantity}</strong> · {row.reason}<br /><small>{row.actor} · {formatQatarDateTime(row.at)}</small>{row.bookingId && <> · <a href={`/staff/bookings/${row.bookingId}`}>{row.bookingId}</a></>}</li>)}</ul>
      </section>}
  </div>;
}
