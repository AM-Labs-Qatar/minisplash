'use client';

import { useState, type ReactNode } from 'react';

export function StockCounts({ rows, low }: { rows: { searchText: string; sku: string; cells: ReactNode }[]; low: boolean }) {
  const [query, setQuery] = useState('');
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches = rows.filter(row => terms.every(term => row.searchText.includes(term)));
  const visible = new Set(matches.map(row => row.sku));

  return <>
    <label className="field inventory-search">Find an item
      <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search by name or SKU" />
    </label>
    <div className="table-wrap" hidden={!matches.length}>
      <table className="table inventory-counts">
        <thead><tr><th>Item</th><th>Free now</th><th>Stock count</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.sku} hidden={!visible.has(row.sku)}>{row.cells}</tr>)}</tbody>
      </table>
    </div>
    {!matches.length && <p className="empty" role="status">{terms.length ? 'No matching items.' : low ? 'No supplies are running low.' : 'No stock items yet.'}</p>}
  </>;
}
