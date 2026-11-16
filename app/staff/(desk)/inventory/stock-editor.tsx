'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { StockItem } from '../../../../lib/operations/model';
import { PhotoField } from '../photo-field';
import { OperationForm } from '../operation-form';

export type StockEditorItem = {
  sku: string;
  name: string;
  kind: 'equipment' | 'consumable';
  low: number;
  lowStockAlerts?: boolean;
  archived?: boolean;
  imageUrl?: string;
  workbook?: StockItem['workbook'];
};

export function StockEditor({
  version,
  title,
  trigger,
  existingSkus = [],
  item,
}: {
  version: number;
  title: string;
  trigger: ReactNode;
  existingSkus?: string[];
  item?: StockEditorItem;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [archived, setArchived] = useState(Boolean(item?.archived));
  const [skuError, setSkuError] = useState('');

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) node.showModal();
    if (!open && node.open) node.close();
  }, [open]);

  return (
    <>
      <button type="button" className={`button small ${item ? 'light' : 'dark'}`} onClick={() => { setArchived(Boolean(item?.archived)); setSkuError(''); setOpen(true); }}>
        {trigger}
      </button>
      <dialog
        ref={dialog}
        className="staff-modal stock-editor-modal" aria-label={title}
        onClose={() => setOpen(false)}
        onCancel={() => setOpen(false)}
      >
        <form method="dialog" className="staff-modal-head">
          <h3>{title}</h3>
          <button type="submit" className="staff-modal-close" aria-label="Close">
            ×
          </button>
        </form>
        {open && item?.workbook && <details className="stock-editor-workbook">
          <summary>Workbook details</summary>
          <p>{item.workbook.category} · Listed: {item.workbook.listed} · {item.workbook.condition}</p>
          {item.workbook.codes?.length ? <p>Item codes: {item.workbook.codes.join(', ')}</p> : null}
          {item.workbook.notes && <p>{item.workbook.notes}</p>}
        </details>}
        {open && (
          <OperationForm key={item?.sku ?? 'add'} operation="stock-details" version={version} label={item ? 'Save changes' : 'Add item'}>
            {item && <input type="hidden" name="originalSku" value={item.sku} />}
            <input type="hidden" name="inventorySettings" value="yes" />
            <div className="field-grid stock-editor-fields">
              <label className="field">
                Item name
                <input name="name" required maxLength={100} defaultValue={item?.name} />
              </label>
              <label className="field">
                SKU
                <input name="sku" required maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9_\-]{0,31}" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
                  aria-invalid={skuError ? true : undefined}
                  onChange={event => {
                    const input = event.currentTarget;
                    const sku = input.value.trim().toUpperCase();
                    const duplicate = sku !== item?.sku.toUpperCase() && existingSkus.includes(sku);
                    const message = duplicate ? 'This SKU is already in use.' : '';
                    input.setCustomValidity(message);
                    setSkuError(message);
                  }}
                  defaultValue={item?.sku} />
                {skuError && <small className="field-error" role="alert">{skuError}</small>}
              </label>
              <label className="field">
                Type
                <select name="kind" defaultValue={item?.kind ?? 'equipment'}>
                  <option value="equipment">Reusable equipment</option>
                  <option value="consumable">Supply</option>
                </select>
              </label>
              <label className="field">
                Low stock alert at
                <input type="number" name="low" min={0} max={1000000} required defaultValue={item?.low ?? 0} />
              </label>
              <label className="field">
                <span><input type="checkbox" name="lowStockAlerts" defaultChecked={item?.lowStockAlerts ?? item?.kind === 'consumable'} /> Low-stock alerts</span>
              </label>
              {item && <label className="field full">
                <span><input type="checkbox" name="archived" checked={archived} onChange={event => setArchived(event.target.checked)} /> Archive item</span>
                <small>Hides it from active stock and new bookings. Find it under Archived items to restore it.</small>
              </label>}
              <div className="stock-editor-image field full">
                {item?.imageUrl && <img src={item.imageUrl} width={96} height={72} alt="Current customer image" />}
                <PhotoField required={!item?.imageUrl && (!item || !archived)}
                  label={item?.imageUrl ? 'Replace customer image' : archived ? 'Customer image' : 'Customer image (required)'} />
              </div>
              {!item && (
                <label className="field">
                  Starting stock count
                  <input type="number" name="openingCount" min={0} max={1000000} required defaultValue={0} />
                </label>
              )}
            </div>
          </OperationForm>
        )}
      </dialog>
    </>
  );
}
