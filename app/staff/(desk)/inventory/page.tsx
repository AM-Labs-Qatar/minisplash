import { redirect } from 'next/navigation';
import { requireOperationsStaff } from '../../../../lib/operations/access';
import { randomUUID } from 'node:crypto';
import { chairOptionLabel } from '../../../../lib/domain/catalog';
import { formatQatarDateTime } from '../../../../lib/domain/qatar-time';
import { emptyOperations } from '../../../../lib/operations/model';
import { inventoryCategories } from '../../../../lib/operations/inventory-categories';
import { availableStock } from '../../../../lib/operations/stock';
import { RecordDialog } from '../record-dialog';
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
  const sections = [['stock', 'Stock'], ['issues', 'Item condition'], ['usage', 'Usage'], ['mappings', 'Mappings'], ['history', 'History']] as const;
  const active = sections.some(([id]) => id === section) ? section : 'stock';
  const available = (item: (typeof ops.stock)[number]) => availableStock(ops, item, now, now + 1, now);
  const rows = ops.stock
    .filter(stock => matchesItem(stock.name + " " + stock.sku))
    .filter(item => !focusedStock || item.sku === focusedStock.sku)
    .filter(item => active !== 'stock' || (view === 'archived' ? item.archived : !item.archived))
    .filter(item => view !== 'low' || hasLowStockAlert(item, available(item)))
    .sort((a, b) => itemLabel(a.name).localeCompare(itemLabel(b.name), undefined, { numeric: true }));
  const packagesFor = (stock: (typeof ops.stock)[number]) => stock.packageIds ?? state.packages.filter(pkg => {
    const sources = [`package:${pkg.id}`, ...pkg.fixed.map(name => `item:${name}`), ...pkg.groups.flatMap(group => group.options.map(name => `item:${name}`))];
    return sources.some(source => ops.recipes[source]?.some(row => row.sku === stock.sku));
  }).map(pkg => pkg.id);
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
    <nav className="inventory-jump inventory-tabs inventory-section-tabs" aria-label="Inventory sections">{sections.map(([id, label]) => <a key={id} aria-current={active === id ? 'page' : undefined} href={id === 'stock' ? '/staff/inventory' : `/staff/inventory?section=${id}`}>{label}</a>)}</nav>
    {focusedStock && <p><a href={active === 'issues' ? '/staff/inventory?section=issues' : '/staff/inventory'}>Show all items</a> · {itemLabel(focusedStock.name)}</p>}
    {view === 'low' && active === 'stock'  && <a className="crumb" href="/staff/inventory">Show all stock</a>}
    {active === 'stock' && <section id="stock-items" className="panel inventory-section">
      <div className="inventory-stock-heading"><h2>{view === 'archived' ? 'Archived items' : 'Stock counts'}</h2>{view === 'archived' ? <a className="text-reset" href="/staff/inventory">Active stock</a> : <a className="text-reset" href="/staff/inventory?view=archived">Archived</a>}<StockEditor canEditCustomerPhoto={principal.role === "management"} version={version} existingSkus={stockSkus} packages={state.packages} title="Add stock" trigger="Add stock" /></div>
      <StockCounts low={view === 'low'} rows={rows.map(item => {
        const name = itemLabel(item.name);
        const categories = inventoryCategories(item);
        return {
          sku: item.sku,
          categories,
          searchText: `${name} ${item.sku} ${item.workbook?.category ?? ''}`.toLowerCase(),
          cells: <>
            <th scope="row"><StockEditor canEditCustomerPhoto={principal.role === "management"} version={version} packages={state.packages} existingSkus={stockSkus} title={name} trigger={<span className="inventory-item"><span className="cell-primary">{name}</span><span className="cell-secondary">{item.sku}</span></span>} item={{...item, packageIds: packagesFor(item)}} /></th>
            <td><span className="inventory-mobile-label">Packages</span>{(packagesFor(item)).map(id => packageNames.get(id)).filter(Boolean).join(', ') || '—'}</td>
            <td><span className="inventory-mobile-label">Total stock</span><strong>{item.quantity}</strong></td>
          </>,
        };
      })} />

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
      {(active === 'issues' || active === 'history') && <form action="/staff/inventory" className="inventory-filters">
        <input type="hidden" name="section" value={active} />
        {active === 'issues' && <input type="hidden" name="condition" value={conditionFilter} />}
        <label className="field inventory-filters-search">Search items<input name="item" type="search" defaultValue={item} placeholder="Item name or SKU" /></label>
        <button className="button small dark" type="submit">Search</button>
      </form>}
      {active === 'issues' && <section id="stock-issues" className="panel inventory-section"><h2>Equipment condition</h2>
        <p><strong>Ready</strong> means usable. <strong>Available</strong> also accounts for units already reserved or out on a booking.</p>
        <nav className="inventory-jump inventory-tabs" aria-label="Filter by condition">
          {conditionFilters.map(([key, label]) => <a key={key} aria-current={conditionFilter === key ? 'page' : undefined}
            href={`/staff/inventory?section=issues&condition=${key}&item=${encodeURIComponent(item)}`}>{label}</a>)}
        </nav>
        <div className="inventory-report">
          {conditionRows.map(({ item, counts, held, totals }) =>
            <RecordDialog key={item.sku} title={itemLabel(item.name)} className="condition-record"
              trigger={<>
                <span className="condition-record-name"><strong>{itemLabel(item.name)}</strong><small>{item.sku} · {item.quantity} total</small></span>
                <span className="inventory-badges">{conditionFilters.slice(1).map(([key, label]) =>
                  key !== 'all' && (key !== 'missing' || totals.missing > 0) &&
                  <span className="inventory-category" data-condition={key} key={key}>{totals[key]} {label}</span>
                )}</span>
                <span aria-hidden="true" className="condition-record-arrow">›</span>
              </>}>
              <OperationForm key={version} version={version} id={randomUUID()} operation="condition" label="Save condition">
                <input type="hidden" name="sku" value={item.sku} />
                {!!held && <p className="muted">{held} held for return reports.</p>}
                <ConditionFields total={item.quantity} held={held} initial={counts} />
                <label className="field">Condition remarks (optional)
                  <textarea name="conditionRemark" rows={3} maxLength={1500} defaultValue={item.conditionRemark} />
                </label>
              </OperationForm>
            </RecordDialog>
          )}
          {conditionRows.length === 0 && <p className="empty">No items match this condition. Clear the search or choose All.</p>}
        </div>
        {openIssues.map(issue => {
          const label = `${stockBySku.get(issue.sku) ?? issue.sku} × ${issue.quantity} · ${issue.kind}`;
          return <RecordDialog key={issue.id} className="condition-record" title={label} trigger={<><strong>{label}</strong><span aria-hidden="true" className="condition-record-arrow">›</span></>}>
          <OperationForm version={version} id={randomUUID()} operation="resolve" label="Resolve issue"><a href={`/staff/bookings/${issue.bookingId}`}>{issue.bookingId}</a><input type="hidden" name="exceptionId" value={issue.id} /><label className="field">What should happen?<select name="resolution"><option value="ready">Make available again</option><option value="retire">{issue.kind === 'damaged' ? 'Retire and keep in stock' : 'Remove missing units from stock'}</option></select></label><label className="field">Reason<input name="reason" required maxLength={160} /></label></OperationForm>
          </RecordDialog>;
        })}
      </section>}
      {active === 'history' && <section id="stock-history" className="panel inventory-section"><h2>Stock history</h2>
        {!ops.movements.length && <p className="empty">No stock changes recorded yet.</p>}
        <ul className="ops-list inventory-report">{ops.movements.filter(row => matchesItem((stockBySku.get(row.sku) ?? "") + " " + row.sku)).reverse().map((row,index) => <li key={index}><strong>{stockBySku.get(row.sku) ?? row.sku} · {row.quantity > 0 ? '+' : ''}{row.quantity}</strong> · {row.reason}<br /><small>{row.actor} · {formatQatarDateTime(row.at)}</small>{row.bookingId && <> · <a href={`/staff/bookings/${row.bookingId}`}>{row.bookingId}</a></>}</li>)}</ul>
      </section>}
  </div>;
}
