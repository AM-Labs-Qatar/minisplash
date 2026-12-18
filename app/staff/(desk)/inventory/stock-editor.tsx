'use client';

import { customerImage, originalProductImage } from '../../../../lib/domain/product-images';

import { createPortal } from 'react-dom';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { StockItem } from '../../../../lib/operations/model';
import { PhotoField } from '../photo-field';
import { OperationForm } from '../operation-form';

export type StockEditorItem = Pick<StockItem, 'quantity' | 'purchasePlace' | 'purchasePrice' | 'purchaseDate' | 'storageLocation' | 'packageIds'> & {
  sku: string;
  name: string;
  kind: 'equipment' | 'consumable';
  low: number;
  lowStockAlerts?: boolean;
  archived?: boolean;
  imageUrl?: string;
  customerImageEdited?: boolean;
  inventoryPhotos?: string[];
  workbook?: StockItem['workbook'];
};

export function StockEditor({
  version,
  title,
  trigger,
  existingSkus = [],
  item,
  packages = [],
  canEditCustomerPhoto,
}: {
  version: number;
  canEditCustomerPhoto: boolean;
  title: string;
  trigger: ReactNode;
  existingSkus?: string[];
  item?: StockEditorItem;
  packages?: {id: string; name: string}[];
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const currentCustomerImage = item && customerImage(item);
  const [open, setOpen] = useState(false);
  const [archived, setArchived] = useState(Boolean(item?.archived));
  const [tab, setTab] = useState('Item');
  const [skuError, setSkuError] = useState('');

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) node.showModal();
    if (!open && node.open) node.close();
  }, [open]);

  return (
    <>
      <button type="button" className={`button small ${item ? 'light' : 'dark'}`} onClick={() => { setArchived(Boolean(item?.archived)); setSkuError(''); setTab('Item'); setOpen(true); }}>
        {trigger}
      </button>
      {open && createPortal(<dialog
        ref={dialog}
        className="staff-modal stock-editor-modal" aria-label={title}
        onClose={() => setOpen(false)}
        onCancel={() => setOpen(false)}
      >
        <form method="dialog" className="staff-modal-head">
          <h3>{title}</h3>
          {item && <button type="button" className="stock-remove" aria-label={archived ? 'Restore item' : 'Remove item from inventory'} title={archived ? 'Restore item' : 'Remove item from inventory'} onClick={() => setArchived(!archived)}>
            {archived ? '↶' : <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/></svg>}
          </button>}
          <button type="submit" className="staff-modal-close" aria-label="Close">
            ×
          </button>
        </form>
        {open && (
          <OperationForm confirmation={archived && !item?.archived
            ? 'Archive ' + title + '? It will leave active inventory. Restore it from Archived items.'
            : undefined} key={item?.sku ?? 'add'} operation="stock-details" version={version} label={archived && !item?.archived ? 'Archive item' : item ? 'Save changes' : 'Add item'}>
            {archived && !item?.archived && <p className="notice warn">This item will be archived when you confirm. Choose Restore item to keep it active.</p>}
            {item && <input type="hidden" name="originalSku" value={item.sku} />}
            <input type="hidden" name="inventorySettings" value="yes" />
            <input type="hidden" name="kind" value={item?.kind ?? 'equipment'} />
            {archived && <input type="hidden" name="archived" value="on" />}
            <nav className="stock-tabs" aria-label="Item sections">{['Item','Stock','Purchase'].map(section => <button key={section} type="button" aria-pressed={tab === section} onClick={() => setTab(section)}>{section}</button>)}</nav>
            <section className="field-grid stock-editor-fields" hidden={tab !== 'Item'} onInvalidCapture={() => setTab('Item')}>
              <label className="field full">
                Item name
                <input name="name" required maxLength={100} defaultValue={item?.name} />
              </label>
              <label className="field">
                Item code
                <input name="sku" required maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9_\-]{0,31}" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
                  aria-invalid={skuError ? true : undefined}
                  onChange={event => {
                    const input = event.currentTarget;
                    const sku = input.value.trim().toUpperCase();
                    const duplicate = sku !== item?.sku.toUpperCase() && existingSkus.includes(sku);
                    const message = duplicate ? 'Choose another item code. This one is already in use.' : '';
                    input.setCustomValidity(message);
                    setSkuError(message);
                  }}
                  defaultValue={item?.sku} />
                {skuError && <small className="field-error" role="alert">{skuError}</small>}
              </label>
              <div className="stock-editor-image field full">
                {currentCustomerImage && <img src={currentCustomerImage} width={52} height={52} alt="Current customer image" />}
                {canEditCustomerPhoto ? <>
                  <PhotoField label="Customer image (optional)" />
                  {item?.imageUrl && <label className="team-check"><input type="checkbox" name="removeImage" />
                    {originalProductImage(item.name) ? 'Restore catalog image' : 'Remove customer image'}
                  </label>}
                </> : <span>Customer image</span>}
              </div>
            </section>
            <section className="field-grid stock-editor-fields" hidden={tab !== 'Stock'} onInvalidCapture={() => setTab('Stock')}>
              <div className="stock-editor-alerts full">
                <label className="stock-editor-check">
                  <input type="checkbox" name="lowStockAlerts" defaultChecked={item?.lowStockAlerts ?? item?.kind === 'consumable'} />
                  Low-stock alert
                </label>
                <label className="field">Alert at
                  <input type="number" name="low" min={0} max={1000000} required defaultValue={item?.low ?? 0} />
                </label>
              </div>
              <fieldset className="full"><legend>Packages</legend>{packages.map(pkg => <label className="team-check" key={pkg.id}><input name="packageId" type="checkbox" value={pkg.id} defaultChecked={item?.packageIds?.includes(pkg.id)} />{pkg.name}</label>)}</fieldset>
              {item && <label className="field">Total stock<input name="quantity" type="number" min={0} max={1000000} required defaultValue={item.quantity} /></label>}
              {!item && (
                <label className="field">
                  Starting stock count
                  <input type="number" name="openingCount" min={0} max={1000000} required defaultValue={0} />
                </label>
              )}
            </section>
            <section className="field-grid stock-editor-fields" hidden={tab !== 'Purchase'} onInvalidCapture={() => setTab('Purchase')}>
              <p className="full muted">Purchase and storage details are optional.</p>
              <label className="field">Place of purchase<input name="purchasePlace" maxLength={200} defaultValue={item?.purchasePlace} /></label>
              <label className="field">Purchase price (QAR)<input name="purchasePrice" type="number" min={0} max={100000000} step="0.01" defaultValue={item?.purchasePrice} /></label>
              <label className="field">Date of purchase<input name="purchaseDate" type="date" defaultValue={item?.purchaseDate} /></label>
              <label className="field">Storage location<input name="storageLocation" maxLength={200} defaultValue={item?.storageLocation} /></label>
              <div className="field full">
                <strong>Inventory photos</strong>
                {!!item?.inventoryPhotos?.length && <div className="photo-gallery">{item.inventoryPhotos.map(id => (
                  <div key={id}>
                    <img src={`/staff/inventory/photos/${id}`} alt="Inventory item" />
                    <label className="team-check"><input type="checkbox" name="removeInventoryPhoto" value={id} /> Remove</label>
                  </div>
                ))}</div>}
                <PhotoField label="Add inventory photos" fieldName="inventoryPhoto" multiple maxPhotos={6} />
              </div>
            </section>
          </OperationForm>
        )}
      </dialog>, document.querySelector('.staff-content') ?? document.body)}
    </>
  );
}
