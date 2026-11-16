'use client';

import { useActionState, useState } from 'react';
import { useActionToast } from '../../../../components/ui/toast';
import { ADDONS, FEATURED, type CustomMenu, type PartyPackage } from '../../../../lib/domain/catalog';
import { saveCustomAction, savePackageAction, type DeskFormState } from '../actions';
import { LineList } from './line-list';

export function PackageForm({ pkg, version, stockOptions }: { pkg: PartyPackage; version: number; stockOptions: string[] }) {
  const [state, action, pending] = useActionState(savePackageAction, null satisfies DeskFormState);
  useActionToast(state);
  const [recommended, setRecommended] = useState(
    pkg.recommendedAddons ?? FEATURED[pkg.id as keyof typeof FEATURED] ?? [],
  );
  const [hidden, setHidden] = useState(Boolean(pkg.hidden));

  function toggleRecommended(name: string) {
    setRecommended((current) => {
      if (current.includes(name)) return current.filter((item) => item !== name);
      if (current.length >= 4) return current;
      return [...current, name];
    });
  }

  return (
    <form action={action} className="panel admin-form pkg-form">
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="id" value={pkg.id} />
      {recommended.map((name) => (
        <input key={name} type="hidden" name="recommendedAddons" value={name} />
      ))}
      <input type="hidden" name="hidden" value={hidden ? 'on' : ''} />

      <section className="pkg-section">
        <div className="pkg-section-head">
          <h2>{pkg.id === 'custom' || !pkg.no ? 'Make your own' : `Package ${Number(pkg.no)}`}</h2>
          <label className="pkg-toggle">
            <input type="checkbox" checked={hidden} onChange={(event) => setHidden(event.target.checked)} />
            Hidden on site
          </label>
        </div>
        <label className="field">
          Name
          <input name="name" defaultValue={pkg.name} maxLength={45} required />
        </label>
        <label className="field">
          Short description
          <textarea name="description" rows={2} defaultValue={pkg.description} maxLength={160} required />
        </label>
      </section>

      {pkg.id === 'custom' ? (
        <section className="pkg-section">
          <h3>Insurance</h3>
          <div className="pkg-money-row">
            <label className="field">
              Insurance (QAR)
              <input name="insurance" type="number" min={0} max={100000} step={1} required defaultValue={pkg.insurance} />
            </label>
          </div>
          <p className="muted pkg-hint">Item prices live under Custom pricing.</p>
        </section>
      ) : (
        <section className="pkg-section">
          <h3>Price</h3>
          <div className="pkg-money-row">
            <label className="field">
              Regular
              <input name="price" type="number" min={0} max={100000} step={1} required defaultValue={pkg.price ?? 0} />
            </label>
            <label className="field">
              Offer
              <input name="offerPrice" type="number" min={0} max={100000} step={1} defaultValue={pkg.offerPrice} />
            </label>
            <label className="field">
              Insurance
              <input name="insurance" type="number" min={0} max={100000} step={1} required defaultValue={pkg.insurance} />
            </label>
          </div>
          <p className="muted pkg-hint">Leave offer blank to charge the regular price.</p>
        </section>
      )}

      {pkg.id !== 'custom' ? (
        <section className="pkg-section">
          <h3>Included</h3>
          <p className="muted pkg-hint"><a href="/staff/inventory">Add new items in Inventory</a> before adding them to a package.</p>
          <LineList name="fixed" label="Items in this package" initial={pkg.fixed} options={stockOptions} />
        </section>
      ) : null}

      {pkg.groups.map((group) => (
        <section className="pkg-section" key={group.id}>
          <h3>{group.name}</h3>
          <LineList
            name={`group-${group.id}`}
            label={`Customer picks ${group.max}`}
            initial={group.options}
            options={stockOptions}
            required
            maxLength={600}
          />
        </section>
      ))}

      <section className="pkg-section">
        <div className="pkg-section-head">
          <h3>Recommended add-ons</h3>
          <small>{recommended.length}/4</small>
        </div>
        <div className="pkg-recommend">
          {ADDONS.filter((item) => !/^\d+ kids$/i.test(item.name)).map((item) => {
            const on = recommended.includes(item.name);
            const locked = !on && recommended.length >= 4;
            return (
              <button
                key={item.name}
                type="button"
                className={on ? 'pkg-pick on' : 'pkg-pick'}
                disabled={locked}
                aria-pressed={on}
                onClick={() => toggleRecommended(item.name)}
              >
                {item.label || item.name}
              </button>
            );
          })}
        </div>
      </section>

      <div className="pkg-actions">
        <button className="button small dark" type="submit" disabled={pending}>
          Save package
        </button>
      </div>
    </form>
  );
}

export function CustomForm({ custom, version }: { custom: CustomMenu; version: number }) {
  const [state, action, pending] = useActionState(saveCustomAction, null satisfies DeskFormState);
  useActionToast(state);
  return (
    <form action={action} className="panel admin-form pkg-form">
      <input type="hidden" name="version" value={version} />
      <section className="pkg-section">
        <h2>Custom pricing</h2>
        <p className="muted pkg-hint">Applies to new Make Your Own requests.</p>
      </section>
      <PriceGroup title="Party inflatables" items={custom.basics.map((item, index) => ({ label: item.name, name: `basics-${index}`, value: item.price }))} />
      <PriceGroup title="Feature inflatables" items={custom.features.map((item, index) => ({ label: item.name, name: `features-${index}`, value: item.price }))} />
      <PriceGroup title="Seating" items={custom.seating.map((item, index) => ({ label: item.name, name: `seating-${index}`, value: item.price }))} />
      <PriceGroup
        title="Extras & delivery"
        items={[
          { label: 'Service & staff', name: 'service', value: custom.service },
          { label: 'Games bundle', name: 'games', value: custom.games },
          { label: 'Extra chair', name: 'chair', value: custom.chair },
          { label: 'Delivery · Doha', name: 'inside', value: custom.inside },
          { label: 'Delivery · Outside Doha', name: 'outside', value: custom.outside },
        ]}
      />
      <div className="pkg-actions">
        <button className="button small dark" type="submit" disabled={pending}>
          Save prices
        </button>
      </div>
    </form>
  );
}

function PriceGroup({
  title,
  items,
}: {
  title: string;
  items: Array<{ label: string; name: string; value: number }>;
}) {
  return (
    <section className="pkg-section">
      <h3>{title}</h3>
      <div className="pkg-price-list">
        {items.map((item) => (
          <label key={item.name} className="pkg-price-row">
            <span>{item.label}</span>
            <input name={item.name} type="number" min={0} max={100000} step={1} required defaultValue={item.value} />
          </label>
        ))}
      </div>
    </section>
  );
}
