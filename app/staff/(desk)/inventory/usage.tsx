import { inventoryUsage } from '../../../../lib/operations/inventory-usage';
import type { ClubBooking } from '../../../../lib/infrastructure/store/types';
import type { Operations } from '../../../../lib/operations/model';

export function InventoryUsage({ ops, bookings, filters }: {
  ops: Operations;
  bookings: ClubBooking[];
  filters: { from?: string; to?: string; usage?: string; item?: string };
}) {
  const { from = '', to = '', usage = 'used', item = '' } = filters;
  const { log, summaries } = inventoryUsage(ops, bookings, { from, to });
  const metric = usage.includes('ordered') ? 'ordered' : 'used';
  const direction = usage.startsWith('least') ? 1 : -1;
  const hits = (name: string, sku: string) => item.trim().toLowerCase().split(/\s+/)
    .every(term => (name + ' ' + sku).toLowerCase().includes(term));
  const shownLog = log.filter(row => hits(summaries.get(row.sku)?.name ?? '', row.sku));
  const ranked = [...summaries.values()].filter(row => hits(row.name, row.sku)).sort((a, b) => direction * (a[metric] - b[metric]) || a.name.localeCompare(b.name));
  return <section id="inventory-usage" className="panel inventory-section">
    <h2>Item usage</h2>
    <p>Ordered counts units on bookings with reserved stock. Used counts units sent out, plus the imported workbook log.</p>
    <form action="/staff/inventory#inventory-usage" className="inventory-filters">
      <input type="hidden" name="section" value="usage" />
      <label className="field inventory-filters-search">Search items<input type="search" name="item" defaultValue={item} placeholder="Item name or SKU" /></label>
      <label className="field">From<input type="date" name="from" defaultValue={from} /></label>
      <label className="field">To<input type="date" name="to" defaultValue={to} /></label>
      <label className="field">Sort by<select name="usage" defaultValue={usage}>
        <option value="used">Most used</option><option value="least-used">Least used</option>
        <option value="ordered">Most ordered</option><option value="least-ordered">Least ordered</option>
      </select></label>
      <button className="button small dark" type="submit">Apply filters</button>
    </form>
    <div className="table-wrap inventory-report"><table className="table inventory-usage-totals"><thead><tr><th>Item</th><th>Units ordered</th><th>Units used</th><th>Events used at</th></tr></thead><tbody>
      {ranked.map(item => <tr key={item.sku}>
        <th scope="row" data-label="Item">{item.name}</th>
        <td data-label="Ordered">{item.ordered}</td>
        <td data-label="Used">{item.used}</td>
        <td data-label="Events">{item.events.size}</td>
      </tr>)}
    </tbody></table></div>
    <details className="ops-ledger"><summary>View usage log ({shownLog.length})</summary>
      <div className="table-wrap inventory-report"><table className="table inventory-usage-log"><thead><tr><th>Event date</th><th>Booking or workbook event</th><th>Item</th><th>Units</th><th>Status</th></tr></thead><tbody>
        {shownLog.map((row, index) => <tr key={index}><td data-label="Date">{row.date}</td><td data-label="Booking or event">{row.historical ? row.ref : <a href={`/staff/bookings/${row.ref}`}>{row.ref}</a>}</td>
          <td data-label="Item">{summaries.get(row.sku)?.name ?? row.sku}</td><td data-label="Units">{row.quantity}</td>
          <td className="ops-phase" data-label="Status">{row.phase}{row.inspection && <small> · {row.inspection.quantity} ready, {row.inspection.damaged} damaged, {row.inspection.missing} missing</small>}</td>
        </tr>)}
      </tbody></table></div>
      {!shownLog.length && <p>No usage logged for these dates.</p>}
    </details>
  </section>;
}
