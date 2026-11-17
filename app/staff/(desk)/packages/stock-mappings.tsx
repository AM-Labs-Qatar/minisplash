'use client';

import { useMemo, useState } from 'react';
import { chairOptionLabel, chairOptionQuantity } from '../../../../lib/domain/catalog';
import type { Quantity, StockItem } from '../../../../lib/operations/model';
import { OperationForm } from '../operation-form';
import { MappingFields } from './mapping-fields';

export function StockMappings({
  stock,
  recipes,
  labels,
  version,
  initialSource,
  scopeKeys,
}: {
  stock: StockItem[];
  recipes: Record<string, Quantity[]>;
  labels: Record<string, string>;
  version: number;
  initialSource?: string;
  scopeKeys?: string[];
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

  const [selected, setSelected] = useState(defaultSource);
  const active = sources.includes(selected) ? selected : defaultSource;
  const quantities = active ? recipes[active] ?? [] : [];
  const chairs = active === 'item:Chair Only' ? 1 : active.startsWith('item:') ? chairOptionQuantity(active.slice(5)) : 0;
  const unmapped = sources.filter((key) => !(recipes[key]?.length));
  const activeLabel = sourceLabel(active, labels);

  if (!sources.length) {
    return (
      <section id="stock-mappings" className="panel admin-form pkg-form stock-mappings">
        <p className="empty">Add items under Contents first, then map them to warehouse stock here.</p>
      </section>
    );
  }

  return (
    <section id="stock-mappings" className="panel admin-form pkg-form stock-mappings">
      <section className="pkg-section">
        <h3>Warehouse stock</h3>
        <p className="muted pkg-hint">
          For each package line, turn on the real equipment it uses when booked. Green = used.
        </p>
        <label className="field pkg-stock-select">
          Package line
          <select value={active} onChange={(event) => setSelected(event.target.value)}>
            {sources.map((key) => (
              <option key={key} value={key}>
                {sourceLabel(key, labels)}
                {recipes[key]?.length ? '' : ' (not mapped)'}
              </option>
            ))}
          </select>
        </label>
        {unmapped.length > 0 ? (
          <p className="notice warn" role="status">
            {unmapped.length} line{unmapped.length === 1 ? '' : 's'} still need stock.
          </p>
        ) : null}
      </section>

      {chairs ? (
        <p className="muted pkg-hint">{chairs} × Chair Only — change chair counts in Inventory.</p>
      ) : active ? (
        <section className="pkg-section">
          <h3 className="pkg-stock-line-title">{activeLabel}</h3>
          <OperationForm key={active} id={crypto.randomUUID()} operation="recipe" version={version} label="Save stock">
            <input type="hidden" name="source" value={active} />
            <MappingFields key={active} stock={stock} quantities={quantities} />
          </OperationForm>
        </section>
      ) : null}
    </section>
  );
}

function sourceLabel(key: string, labels: Record<string, string>): string {
  if (key.startsWith('package:')) return 'Setup supplies';
  if (key.startsWith('item:') && chairOptionQuantity(key.slice(5))) return chairOptionLabel(key.slice(5));
  return shortLabel(labels[key] ?? key);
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
