'use client';

import { useActionState, useState } from 'react';
import { useActionToast } from '../../../../components/ui/toast';
import { ADDONS, PACKAGE_BENEFITS, packageBenefits, packageRecommendations, customChoiceGroups, type CustomMenu, type PartyPackage } from '../../../../lib/domain/catalog';
import { saveCustomAction, savePackageAction, type DeskFormState } from '../actions';
import { ItemSearch, ItemSelect, matchesItem } from '../item-search';
import { CoverPicker, type CoverOption } from './cover-picker';
import { LineList } from './line-list';

export type PackageCatalogSection = 'listing' | 'contents' | 'addons';

export function PackageForm({
  pkg,
  version,
  stockOptions,
  coverOptions,
  archivedNames,
  creating = false,
  section,
}: {
  pkg: PartyPackage;
  version: number;
  stockOptions: string[];
  coverOptions: CoverOption[];
  archivedNames: string[];
  creating?: boolean;
  section: PackageCatalogSection;
}) {
  const [state, action, pending] = useActionState(savePackageAction, null satisfies DeskFormState);
  useActionToast(state);
  const [recommended, setRecommended] = useState(
    packageRecommendations(pkg),
  );
  const [hidden, setHidden] = useState(Boolean(pkg.hidden));
  const [addonQuery, setAddonQuery] = useState('');
  const [groups, setGroups] = useState(pkg.groups);
  const existingItems = [...pkg.fixed, ...pkg.groups.flatMap(group => group.options)];
  const menuOptions = [...new Set([...stockOptions, ...existingItems])].filter(name => !archivedNames.includes(name)).sort((a, b) => a.localeCompare(b));

  const visibleAddons = ADDONS.filter((item) => !/^\d+ kids$/i.test(item.name) &&
    (!archivedNames.includes(item.name) || recommended.includes(item.name)) && matchesItem(item.label || item.name, addonQuery));

  function toggleRecommended(name: string) {
    setRecommended((current) => {
      if (current.includes(name)) return current.filter((item) => item !== name);
      if (current.length >= 4) return current;
      return [...current, name];
    });
  }

  return (
    <form onReset={event => event.preventDefault()} action={action} className="panel admin-form pkg-form">
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="id" value={pkg.id} />
      {creating && <input type="hidden" name="creating" value="yes" />}
      {recommended.map((name) => (
        <input key={name} type="hidden" name="recommendedAddons" value={name} />
      ))}
      <input type="hidden" name="hidden" value={hidden ? 'on' : ''} />
      <input type="hidden" name="choiceGroups" value="yes" />
      <input type="hidden" name="benefitsEditor" value="yes" />

      {/* Keep every catalog field mounted so one Save covers all tabs. */}
      <div hidden={section !== 'listing'}>
        <section className="pkg-section">
          <div className="pkg-section-head">
            <h2>{creating ? 'New package' : pkg.id === 'custom' ? 'Make your own' : `Package ${Number(pkg.no)}`}</h2>
            <label className="pkg-toggle">
              <input type="checkbox" checked={hidden} onChange={(event) => setHidden(event.target.checked)} />
              Hidden on site
            </label>
          </div>
          <label className="field">
            Name
            <input name="name" defaultValue={pkg.name} maxLength={45} required={section === 'listing'} />
          </label>
          <label className="field">
            Short description
            <textarea name="description" rows={2} defaultValue={pkg.description} maxLength={160} required={section === 'listing'} />
          </label>
          <label className="field">Age range (optional)
            <input name="age" defaultValue={pkg.age} maxLength={28} placeholder="1½–7" />
          </label>
          <label className="field">Highlight (optional)
            <input name="highlight" defaultValue={pkg.highlight} maxLength={65} />
          </label>
          <CoverPicker pkg={pkg} options={coverOptions} />
        </section>

        {pkg.id === 'custom' ? (
          <section className="pkg-section">
            <h3>Insurance</h3>
            <div className="pkg-money-row">
              <label className="field">
                Insurance (QAR)
                <input name="insurance" type="number" min={0} max={100000} step={1} required={section === 'listing'} defaultValue={pkg.insurance} />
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
                <input name="price" type="number" min={0} max={100000} step={1} required={section === 'listing'} defaultValue={pkg.price ?? 0} />
              </label>
              <label className="field">
                Offer
                <input name="offerPrice" type="number" min={0} max={100000} step={1} defaultValue={pkg.offerPrice} />
              </label>
              <label className="field">
                Insurance
                <input name="insurance" type="number" min={0} max={100000} step={1} required={section === 'listing'} defaultValue={pkg.insurance} />
              </label>
            </div>
            <p className="muted pkg-hint">Leave offer blank to charge the regular price.</p>
          </section>
        )}
      </div>

      <div hidden={section !== 'contents'} className="pkg-contents">
        <section className="pkg-section">
          <div className="pkg-section-head">
            <h3>Always included</h3>
            <small><a href="/staff/inventory">Inventory</a></small>
          </div>
          <LineList name="fixed" label="Items" initial={pkg.fixed} options={menuOptions} />
          <div>
            <h4 className="pkg-subhead">Setup and staffing</h4>
            <div className="pkg-benefit-list">
              {PACKAGE_BENEFITS.map((benefit) => (
                <label key={benefit} className="pkg-toggle">
                  <input type="checkbox" name="benefits" value={benefit} defaultChecked={packageBenefits(pkg).includes(benefit)} />
                  {benefit}
                </label>
              ))}
            </div>
          </div>
        </section>

        {groups.map(group => (
          <section className="pkg-section" key={group.id}>
            <div className="pkg-section-head">
              <h3>Choice group</h3>
              <button type="button" className="button small danger-action" onClick={() => {
                if (window.confirm('Remove this choice group and all its options from the draft? Save the package to apply the change.')) setGroups(current => current.filter(item => item.id !== group.id));
              }}>Remove</button>
            </div>
            <input type="hidden" name="choiceGroupId" value={group.id} />
            <div className="pkg-money-row pkg-choice-meta">
              <label className="field">
                Name
                <input name={`choiceName-${group.id}`} defaultValue={group.name} maxLength={60} required={section === 'contents'} />
              </label>
              <label className="field">
                Min
                <input type="number" name={`choiceMin-${group.id}`} defaultValue={group.min} min={0} max={20} required={section === 'contents'} />
              </label>
              <label className="field">
                Max
                <input type="number" name={`choiceMax-${group.id}`} defaultValue={group.max} min={1} max={20} required={section === 'contents'} />
              </label>
            </div>
            <LineList name={`group-${group.id}`} label="Options" initial={group.options} options={menuOptions} />
          </section>
        ))}
      </div>

      <div hidden={section !== 'addons'}>
        <section className="pkg-section">
          <div className="pkg-section-head">
            <h3>Recommended add-ons</h3>
            <small>{recommended.length}/4</small>
          </div>
          <p className="muted pkg-hint">{recommended.length >= 4 ? 'Four selected. Deselect one to recommend another.' : 'Choose up to four optional extras.'}</p>
          <ItemSearch value={addonQuery} onChange={setAddonQuery} label="Search add-ons" />
          <div className="pkg-recommend">
            {!visibleAddons.length && <p role="status">{addonQuery ? 'No matches. Try another name.' : 'There are no active add-ons.'}</p>}
            {visibleAddons.map((item) => {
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
      </div>

      <div className="pkg-actions">
        {section === 'contents' && groups.length >= 30 && <small>30 groups selected. Remove one to add another.</small>}
        {section === 'contents' ? (
          <button type="button" className="button small light" disabled={groups.length >= 30} onClick={() => setGroups(current => [
            ...current, { id: `choice-${crypto.randomUUID()}`, item: '', name: '', min: 0, max: 1, options: [] },
          ])}>Add choice group</button>
        ) : null}
        <button className="button small dark" type="submit" disabled={pending}>
          {creating ? 'Create package' : 'Save package'}
        </button>
      </div>
    </form>
  );
}

export function CustomForm({ custom, version, stockOptions }: { custom: CustomMenu; version: number; stockOptions: string[] }) {
  const [state, action, pending] = useActionState(saveCustomAction, null satisfies DeskFormState);
  useActionToast(state);
  return (
    <form onReset={event => event.preventDefault()} action={action} className="panel admin-form pkg-form">
      <input type="hidden" name="version" value={version} />
      <section className="pkg-section">
        <h2>Custom pricing</h2>
        <p className="muted pkg-hint">Applies to new Make Your Own requests.</p>
      </section>
      <input type="hidden" name="customMenu" value="yes" />
      {customChoiceGroups(custom).map(group => <CustomChoiceEditor key={group.id} group={group} stockOptions={stockOptions} />)}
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

function CustomChoiceEditor({ group, stockOptions }: {
  group: ReturnType<typeof customChoiceGroups>[number];
  stockOptions: string[];
}) {
  const [items, setItems] = useState(group.options);
  const [draft, setDraft] = useState('');
  const [min, setMin] = useState(group.min);
  const [max, setMax] = useState(Math.min(group.max, 20, items.length));
  const choices = stockOptions.filter(name => !items.some(item => item.name === name));
  return (
    <section className="pkg-section">
      <h3>{group.name}</h3>
      {group.id !== 'seating' ? <div className="pkg-money-row">
        <label className="field">Minimum picks
          <input type="number" name={`min-${group.id}`} min={0} max={Math.min(20, items.length)} value={min} onChange={event => setMin(Number(event.target.value))} required />
        </label>
        <label className="field">Maximum picks
          <input type="number" name={`max-${group.id}`} min={min} max={Math.min(20, items.length)} value={max} onChange={event => setMax(Number(event.target.value))} required />
        </label>
      </div> : <input type="hidden" name="min-seating" value={0} />}
      <div className="pkg-price-list">
        {items.map((item, index) => <div key={item.name} className="pkg-price-row">
          <input type="hidden" name={`menu-${group.id}`} value={item.name} />
          <label className="field">{item.name} (QAR)
            <input type="number" name={`${group.id}-${index}`} min={0} max={100000} required defaultValue={item.price} />
          </label>
          <button type="button" className="button small danger-action" aria-label={`Remove ${item.name}`} onClick={() => {
            if (!window.confirm('Remove ' + item.name + ' from custom pricing? Save to apply the change.')) return;
            setItems(current => current.filter(row => row.name !== item.name));
            setMax(current => Math.min(current, items.length - 1));
            setMin(current => Math.min(current, items.length - 1));
          }}>Remove</button>
        </div>)}
      </div>
      <div className="pkg-line-add">
        <ItemSelect value={draft} onChange={setDraft} label="Add item"
          options={choices.map(name => ({ value: name, label: name }))} />
        {!choices.includes(draft) && <small>{choices.length ? 'Choose an item before adding.' : 'All available items are included.'}</small>}
        <button type="button" className="button small light" disabled={!choices.includes(draft)} onClick={() => {
          setItems(current => [...current, { name: draft, price: 0 }]);
          if (max === items.length && max < 20) setMax(max + 1);
          setDraft('');
        }}>Add</button>
      </div>
    </section>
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
