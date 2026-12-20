'use client';

import { useEffect, useState, type ReactNode } from 'react';

const pageSize = 12;

export function StockCounts({ rows, low }: { rows: { searchText: string; sku: string; categories: string[]; cells: ReactNode }[]; low: boolean }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(0);
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    setQuery(params.get('find') ?? '');
    setCategory(params.get('category') ?? '');
    const saved = Number(params.get('page'));
    if (Number.isSafeInteger(saved) && saved > 0) setPage(saved - 1);
  }, []);

  function filter(nextQuery: string, nextCategory: string, nextPage = 0) {
    setQuery(nextQuery);
    setCategory(nextCategory);
    setPage(nextPage);
    const url = new URL(location.href);
    for (const [key, value] of Object.entries({ find: nextQuery, category: nextCategory, page: nextPage ? String(nextPage + 1) : '' })) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    history.replaceState(null, '', url);
  }

  const categories = [...new Set(rows.flatMap(row => row.categories))].sort((a, b) => a.localeCompare(b));
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches = rows.filter(row => (!category || row.categories.includes(category)) &&
    terms.every(term => row.searchText.includes(term) || row.categories.some(label => label.toLowerCase().includes(term))));
  const lastPage = Math.max(0, Math.ceil(matches.length / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);
  const start = currentPage * pageSize;
  const visible = new Set(matches.slice(start, start + pageSize).map(row => row.sku));

  return <>
    <div className="inventory-filters">
      <label className="field">Find an item
        <input type="search" value={query} onChange={event => filter(event.target.value, category)} placeholder="Name or SKU" />
      </label>
      <label className="field">Category
        <select value={category} onChange={event => filter(query, event.target.value)}>
          <option value="">All categories</option>
          {categories.map(label => <option key={label}>{label}</option>)}
        </select>
      </label>
    </div>
    {(query || category) && <button type="button" className="text-reset" onClick={() => filter('', '')}>Clear filters</button>}
    <div className="table-wrap inventory-counts-wrap inventory-records" hidden={!matches.length}>
      <table className="table inventory-counts" role="table">
        <colgroup><col /><col className="inventory-free-column" /><col className="inventory-count-column" /></colgroup>
        <thead><tr><th scope="col">Item</th><th scope="col">Packages</th><th scope="col">Total stock</th></tr></thead>
        <tbody role="rowgroup">{rows.map(row => <tr role="row" key={row.sku} hidden={!visible.has(row.sku)} onClick={event => {
          const target = event.target;
          if (!(target instanceof Element) || !event.currentTarget.contains(target) || target.closest('button, a, input, select, textarea, label')) return;
          event.currentTarget.querySelector<HTMLButtonElement>('th button')?.click();
        }}>{row.cells}</tr>)}</tbody>
      </table>
    </div>
    {matches.length > 0 && <nav className="inventory-pagination" aria-label="Stock pages">
      <span role="status">{start + 1}–{Math.min(start + pageSize, matches.length)} of {matches.length} items</span>
      <button className="button small light" type="button" disabled={currentPage === 0} onClick={() => filter(query, category, currentPage - 1)}>Previous</button>
      <button className="button small light" type="button" disabled={currentPage === lastPage} onClick={() => filter(query, category, currentPage + 1)}>Next</button>
    </nav>}
    {!matches.length && <p className="empty" role="status">{(terms.length || category) ? 'No items match. Check the spelling or clear the category.' : low ? 'No supplies are running low.' : 'No stock items yet.'}</p>}
  </>;
}
