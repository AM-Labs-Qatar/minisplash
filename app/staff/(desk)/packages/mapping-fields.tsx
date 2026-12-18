'use client';

import { useMemo, useState } from 'react';
import type { Quantity, StockItem } from '../../../../lib/operations/model';
import { matchesItem } from '../item-search';

type Row = { sku: string; quantity: number };

/** Green-pill toggle of warehouse SKUs; qty edits only appear when selected. */
export function MappingFields({ stock, quantities }: { stock: StockItem[]; quantities: Quantity[] }) {
  const [rows, setRows] = useState<Row[]>(() => quantities.map((row) => ({ sku: row.sku, quantity: row.quantity })));
  const [query, setQuery] = useState('');

  const selected = useMemo(() => new Map(rows.map((row) => [row.sku, row.quantity])), [rows]);
  const visible = useMemo(
    () => stock.filter((item) => !item.archived && matchesItem(`${item.name} ${item.sku}`, query)),
    [stock, query],
  );

  function toggle(sku: string) {
    setRows((current) => {
      if (current.some((row) => row.sku === sku)) return current.filter((row) => row.sku !== sku);
      return [...current, { sku, quantity: 1 }];
    });
  }

  function setQty(sku: string, quantity: number) {
    setRows((current) => current.map((row) => (row.sku === sku ? { ...row, quantity } : row)));
  }

  return (
    <div className="pkg-mapping">
      <input type="hidden" name="mappingRows" value="yes" />
      {rows.map((row) => (
        <span key={row.sku}>
          <input type="hidden" name="mappingSku" value={row.sku} />
          <input type="hidden" name="mappingQuantity" value={row.quantity} />
        </span>
      ))}
      {stock.filter((item) => !item.archived).length > 8 ? (
        <label className="field">Filter warehouse items<input
          className="pkg-lines-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter SKUs…"
          aria-label="Filter warehouse SKUs"
        /></label>
      ) : null}
      <div className="pkg-recommend" role="group" aria-label="Warehouse SKUs">
        {visible.map((item) => {
          const qty = selected.get(item.sku);
          const on = qty != null;
          return (
            <span key={item.sku} className={on ? 'pkg-mapping-pick on' : 'pkg-mapping-pick'}>
              <button type="button" className={on ? 'pkg-pick on' : 'pkg-pick'} aria-pressed={on} onClick={() => toggle(item.sku)}>
                {item.name}
              </button>
              {on ? (
                <label className="pkg-mapping-qty">
                  <span>Qty</span>
                  <input
                    type="number" aria-label={`Quantity for ${item.name}`}
                    min={1}
                    step={1}
                    value={qty}
                    onChange={(event) => setQty(item.sku, Math.max(1, Number(event.target.value) || 1))}
                  />
                </label>
              ) : null}
            </span>
          );
        })}
        {!visible.length ? <p className="muted pkg-hint">No matches. Clear the search to see all options.</p> : null}
      </div>
      {!rows.length ? <p className="muted pkg-hint">Nothing selected — this line won’t reserve stock.</p> : null}
    </div>
  );
}
