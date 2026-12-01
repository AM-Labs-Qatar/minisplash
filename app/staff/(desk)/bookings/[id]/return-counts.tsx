'use client';

import { useState } from 'react';

export function ReturnCounts({ sku, name, quantity }: { sku: string; name: string; quantity: number }) {
  const [damaged, setDamaged] = useState(0);
  const [missing, setMissing] = useState(0);
  const ready = quantity - damaged - missing;

  return <fieldset className="ops-inspection">
    <legend>{name} · {quantity} sent</legend>
    <input type="hidden" name="sku" value={sku} />
    <input type="hidden" name={`good-${sku}`} value={ready} />
    <div className="field-grid return-counts">
      <label className="field">Damaged
        <input type="number" min={0} max={Math.max(0, quantity - missing)} name={`damaged-${sku}`} required value={damaged}
          onChange={event => setDamaged(Number(event.target.value))} />
      </label>
      <label className="field">Missing
        <input type="number" min={0} max={Math.max(0, quantity - damaged)} name={`missing-${sku}`} required value={missing}
          onChange={event => setMissing(Number(event.target.value))} />
      </label>
      <output aria-live="polite">{ready < 0 ? `Damaged and missing cannot exceed ${quantity} sent.` : `${ready} ready`}</output>
    </div>
  </fieldset>;
}
