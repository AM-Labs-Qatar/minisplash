'use client';

import { useState } from 'react';
import { STOCK_CONDITIONS, type StockCondition } from '../../../../lib/operations/model';

export function ConditionFields({ total, held, initial }: { total: number; held: number; initial: StockCondition }) {
  const [counts, setCounts] = useState(initial);
  const ready = total - held - Object.values(counts).reduce((sum, count) => sum + count, 0);
  return <div className="field-grid">
    <label className="field">Ready <output className="condition-ready" aria-live="polite">{ready < 0 ? 'Check counts' : ready}</output></label>
    {STOCK_CONDITIONS.map(key => <label className="field" key={key}>{key === 'repair' ? 'In repair' : key === 'damaged' ? 'Damaged' : 'Retired'}
      <input type="number" name={key} min={0} max={Math.max(0, ready + counts[key])} aria-invalid={ready < 0 || undefined} required value={counts[key]}
        onChange={event => setCounts(current => ({ ...current, [key]: Number(event.target.value) }))} />
    </label>)}
    {ready < 0 && <p className="field-error full" role="alert">Reduce the combined counts by {-ready}. Only {total - held} units are available after open issues.</p>}
  </div>;
}
