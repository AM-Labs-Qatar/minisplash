'use client';

import { useMemo, useState } from 'react';
import { chairOptionLabel, chairOptionQuantity } from '../../../../lib/domain/catalog';
import { expandSources } from '../../../../lib/operations/booking-stock';
import type { Quantity, StockItem } from '../../../../lib/operations/model';
import { OperationForm } from '../operation-form';
import { ItemSearch, matchesItem } from '../item-search';
import { MappingFields } from './mapping-fields';

export function StockMappings({
  stock,
  recipes,
  labels,
  version,
  initialSource,
  scopeKeys,
  alwaysKeys,
}: {
  stock: StockItem[];
  recipes: Record<string, Quantity[]>;
  labels: Record<string, string>;
  version: number;
  initialSource?: string;
  scopeKeys?: string[];
  /** Package setup + fixed items — equipment every booking of this package reserves. */
  alwaysKeys?: string[];
}) {
  const sources = useMemo(() => {
    const keys = scopeKeys?.length ? scopeKeys : Object.keys(recipes);
    const withInitial = initialSource && !keys.includes(initialSource) ? [initialSource, ...keys] : keys;
    return [...new Set(withInitial)].sort(compareStockSources);
  }, [recipes, scopeKeys, initialSource]);

  const packageKey = sources.find((key) => key.startsWith('package:'));
  const defaultSource =
    (initialSource && sources.includes(initialSource) && initialSource) ||
    packageKey ||
    sources[0] ||
    '';

  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(defaultSource);
  const active = sources.includes(selected) ? selected : defaultSource;
  const quantities = active ? recipes[active] ?? [] : [];
  const chairs = active === 'item:Chair Only' ? 1 : active.startsWith('item:') ? chairOptionQuantity(active.slice(5)) : 0;
  const unmapped = sources.filter((key) => !(recipes[key]?.length));
  const bySku = useMemo(() => new Map(stock.map((item) => [item.sku, item])), [stock]);
  const alwaysDemand = useMemo(() => {
    if (!alwaysKeys?.length) return [];
    return expandSources(
      recipes,
      alwaysKeys.map((key) => ({ key, quantity: 1 })),
    )
      .map((row) => ({
        name: bySku.get(row.sku)?.name ?? row.sku,
        quantity: row.quantity,
        kind: bySku.get(row.sku)?.kind,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [alwaysKeys, recipes, bySku]);

  if (!sources.length) {
    return (
      <section id="stock-mappings" className="panel admin-form pkg-form stock-mappings">
        <section className="pkg-section">
          <h3>Stock</h3>
          <p className="empty">No stock lines for this package yet.</p>
        </section>
      </section>
    );
  }

  return (
    <section id="stock-mappings" className="panel admin-form pkg-form stock-mappings">
      <section className="pkg-section">
        <div className="pkg-section-head">
          <h3>Stock</h3>
          {unmapped.length > 0 ? <small className="pkg-warn">{unmapped.length} unmapped</small> : null}
        </div>
        <p className="muted pkg-hint">Equipment a booking uses, and how many units it needs.</p>
        {alwaysDemand.length > 0 ? (
          <div className="pkg-stock-summary" role="region" aria-label="Always reserved for this package">
            <p className="pkg-stock-summary-title">Always reserved for this package</p>
            <ul className="pkg-stock-summary-list">
              {alwaysDemand.map((row) => (
                <li key={row.name}>
                  <span>{row.name}</span>
                  <b>×{row.quantity}</b>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {unmapped.length > 0 ? (
          <p className="notice warn" role="status">
            {unmapped.slice(0, 5).map((key) => labels[key] ?? key).join(', ')}
            {unmapped.length > 5 ? ', …' : ''} need stock components.
          </p>
        ) : null}
        <ItemSearch value={query} onChange={setQuery} />
        <div className="pkg-stock-tabs" role="tablist" aria-label="Stock lines">
          {sources.filter(key => matchesItem(labels[key] ?? key, query)).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              className={active === key ? 'pkg-pick on' : 'pkg-pick'}
              aria-selected={active === key}
              onClick={() => setSelected(key)}
            >
              {key.startsWith('package:')
                ? 'Setup supplies'
                : key.startsWith('item:') && chairOptionQuantity(key.slice(5))
                  ? chairOptionLabel(key.slice(5))
                  : shortLabel(labels[key] ?? key)}
              {recipes[key]?.length ? '' : ' ·'}
            </button>
          ))}
        </div>
      </section>
      {chairs ? (
        <p className="muted pkg-hint">{chairs} × Chair Only. Update the chair count in Inventory.</p>
      ) : active ? (
        <OperationForm key={active} id={crypto.randomUUID()} operation="recipe" version={version} label="Save stock mapping">
          <input type="hidden" name="source" value={active} />
          <MappingFields key={active} stock={stock} quantities={quantities} />
        </OperationForm>
      ) : null}
    </section>
  );
}

function compareStockSources(a: string, b: string): number {
  const rank = (key: string) => (key.startsWith('package:') ? 0 : 1);
  const byKind = rank(a) - rank(b);
  if (byKind) return byKind;
  return a.localeCompare(b);
}

function shortLabel(label: string): string {
  return label.replace(/ · setup( supplies)?$/, '').replace(/^Tables & chairs for /, '');
}
