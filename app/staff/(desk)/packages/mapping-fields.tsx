'use client';

import { ItemSelect } from '../item-search';
import { useRef, useState } from 'react';
import type { Quantity, StockItem } from '../../../../lib/operations/model';

export function MappingFields({ stock, quantities }: { stock: StockItem[]; quantities: Quantity[] }) {
  const [rows, setRows] = useState(quantities.map((row, index) => ({ ...row, key: index })));
  const nextKey = useRef(quantities.length);

  return (
    <>
      <input type="hidden" name="mappingRows" value="yes" />
      {rows.length === 0 ? <p className="muted pkg-hint">No components. Add one, or save empty to mark untracked.</p> : null}
      {rows.map((row, index) => (
        <div className="inventory-mapping-row" key={row.key}>
          <ItemSelect name="mappingSku" required value={row.sku} label="Choose a SKU"
            onChange={sku => setRows(current => current.map(item => item.key === row.key ? { ...item, sku } : item))}
            options={stock.filter(item => !item.archived || item.sku === row.sku).map(item => ({ value: item.sku, label: item.name }))} />
          <label className="field">
            Qty
            <input name="mappingQuantity" type="number" min={1} step={1} required defaultValue={row.quantity} />
          </label>
          <button
            type="button"
            className="button small light"
            aria-label={`Remove stock row ${index + 1}`}
            onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}
          >
            Remove
          </button>
        </div>
      ))}
      {stock.length > 0 ? (
        <button
          type="button"
          className="button small light"
          onClick={() => {
            const key = nextKey.current++;
            setRows((current) => [...current, { key, sku: '', quantity: 1 }]);
          }}
        >
          Add component
        </button>
      ) : null}
    </>
  );
}
