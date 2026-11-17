'use client';

import { useState } from 'react';
import { OperationForm } from '../../operation-form';
import { SearchableItems } from '../../item-search';

type PackingItem = { sku: string; name: string; quantity: number };

export function PackingChecklist({ bookingId, operationId, version, items }: {
  bookingId: string;
  operationId: string;
  version: number;
  items: PackingItem[];
}) {
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const count = items.filter(item => checked.has(item.sku)).length;

  return (
    <OperationForm id={operationId} bookingId={bookingId} version={version} operation="fulfil" label="Mark packed" submitDisabled={count !== items.length}>
      <input type="hidden" name="phase" value="packed" />
      <fieldset className="packing-checklist">
        <legend>Packing checklist</legend>
        <p className="muted" role="status">{count} of {items.length} checked</p>
        <SearchableItems label="Search packing items" rows={items.map(item => ({
          id: item.sku,
          text: `${item.name} ${item.sku}`,
          content: <label className="packing-item">
            <input type="checkbox" name="packedSku" value={item.sku} checked={checked.has(item.sku)} onChange={event => {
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
          </label>,
        }))} />
      </fieldset>
    </OperationForm>
  );
}
