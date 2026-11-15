'use client';

import { useMemo, useState } from 'react';
import type { Quantity, StockItem } from '../../../../lib/operations/model';
import { OperationForm } from '../operation-form';
import { MappingFields } from './mapping-fields';

export function StockMappings({
  stock,
  recipes,
  labels,
  version,
  initialSource,
}: {
  stock: StockItem[];
  recipes: Record<string, Quantity[]>;
  labels: Record<string, string>;
  version: number;
  initialSource?: string;
}) {
  const sources = useMemo(
    () => Object.keys(recipes).sort((a, b) => (labels[a] ?? a).localeCompare(labels[b] ?? b)),
    [recipes, labels],
  );
  const [selected, setSelected] = useState(initialSource && sources.includes(initialSource) ? initialSource : sources[0] ?? '');
  const quantities = selected ? recipes[selected] ?? [] : [];
  const unmapped = sources.filter((key) => !(recipes[key]?.length));

  return (
    <section id="stock-mappings" className="panel admin-form stock-mappings">
      <h2>Stock used by bookings</h2>
      <p className="muted">Choose the equipment a booking uses and how many units it needs. Add new equipment from Inventory.</p>
      {!sources.length ? (
        <p className="empty">No stock mappings yet. Save packages or seed catalog stock first.</p>
      ) : (
        <>
          {unmapped.length > 0 && (
            <p className="notice warn" role="status">
              {unmapped.length} mapping{unmapped.length === 1 ? '' : 's'} need stock components: {unmapped.slice(0, 5).map((key) => labels[key] ?? key).join(', ')}
              {unmapped.length > 5 ? '…' : ''}.
            </p>
          )}
          <label className="field">
            Package item or add-on
            <select value={selected} onChange={(event) => setSelected(event.target.value)}>
              {sources.map((key) => (
                <option key={key} value={key}>{labels[key] ?? key}{recipes[key]?.length ? '' : ' · unmapped'}</option>
              ))}
            </select>
          </label>
          {selected && (
            <OperationForm key={selected} id={crypto.randomUUID()} operation="recipe" version={version} label="Save stock mapping">
              <input type="hidden" name="source" value={selected} />
              <MappingFields key={selected} stock={stock} quantities={quantities} />
            </OperationForm>
          )}
        </>
      )}
    </section>
  );
}
