'use client';

import { useState } from 'react';
import { OperationForm } from '../../operation-form';

type PackingItem = { sku: string; name: string; quantity: number };

export function PackingChecklist({ bookingId, operationId, version, items, phase = 'packed' }: {
  bookingId: string;
  operationId: string;
  version: number;
  items: PackingItem[];
  phase?: 'packed' | 'collected';
}) {
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const collecting = phase === 'collected';
  const count = items.filter(item => checked.has(item.sku)).length;

  return (
    <OperationForm id={operationId} bookingId={bookingId} version={version} operation="fulfil" label={collecting ? "Mark collected" : "Mark packed"} submitDisabled={count !== items.length}
      disabledReason={`Check the remaining ${items.length - count} ${items.length - count === 1 ? 'item' : 'items'} to continue.`}>
      <input type="hidden" name="phase" value={phase} />
      <fieldset className="packing-checklist">
        <legend>{collecting ? "Collection checklist" : "Packing checklist"}</legend>
        <p className="muted" role="status">{count} of {items.length} checked</p>
        <progress aria-label={collecting ? 'Collection progress' : 'Packing progress'} max={items.length || 1} value={count} />
        <div className="packing-items">
          {items.map(item => <label className="packing-item" key={item.sku}>
            <input type="checkbox" name={collecting ? "collectedSku" : "packedSku"} value={item.sku} checked={checked.has(item.sku)} onChange={event => {
              const selected = event.currentTarget.checked;
              setChecked(previous => {
                const next = new Set(previous);
                if (selected) next.add(item.sku);
                else next.delete(item.sku);
                return next;
              });
            }} />
            <span>{item.name}</span>
            <strong>× {item.quantity}</strong>
          </label>)}
        </div>
      </fieldset>
    </OperationForm>
  );
}
