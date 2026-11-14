'use client';

import { useActionState, useState } from 'react';
import {ADDONS,FEATURED,type CustomMenu,type PartyPackage} from '../../../../lib/domain/catalog';
import { saveCustomAction, savePackageAction, type DeskFormState } from '../actions';

export function PackageForm({ pkg, version }: { pkg: PartyPackage; version: number }) {
  const [state, action, pending] = useActionState(savePackageAction, null satisfies DeskFormState);
  const [recommended,setRecommended]=useState(pkg.recommendedAddons??FEATURED[pkg.id as keyof typeof FEATURED]??[]);
  const label = pkg.id === 'custom' || !pkg.no ? 'Custom package' : `Package ${Number(pkg.no)}`;
  return (
    <form action={action} className="panel admin-form">
      <span className="package-label">{label}</span>
      <h2>{pkg.name}</h2>
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="id" value={pkg.id} />
      <div className="field-grid">
        <label className="field full">
          Package name
          <input name="name" defaultValue={pkg.name} maxLength={45} required />
        </label>
        <label className="field full">
          Description
          <textarea name="description" defaultValue={pkg.description} maxLength={160} required />
        </label>
        {pkg.id === 'custom' ? null : (
          <>
          <label className="field">
            Regular price (QAR)
            <input name="price" type="number" min={0} max={100000} step={1} required defaultValue={pkg.price ?? 0} />
          </label>
          <label className="field">
            Offer price (QAR)
            <input name="offerPrice" type="number" min={0} max={100000} step={1} defaultValue={pkg.offerPrice} />
            <small>Leave blank to charge the regular price.</small>
          </label>
          </>
        )}
        <label className="field">
          Insurance (QAR)
          <input name="insurance" type="number" min={0} max={100000} step={1} required defaultValue={pkg.insurance} />
        </label>
        {pkg.id === 'custom' ? null : (
          <label className="field full">
            Included items · one per line
            <textarea name="fixed" maxLength={1200} defaultValue={pkg.fixed.join('\n')} />
          </label>
        )}
        {pkg.groups.map((group) => (
          <label className="field full" key={group.id}>
            {group.name} options · pick {group.max}
            <textarea name={`group-${group.id}`} maxLength={600} required defaultValue={group.options.join('\n')} />
          </label>
        ))}
      </div>
      <fieldset className="recommendation-settings"><legend>Recommended add-ons · choose up to 4</legend>{ADDONS.map(item=><label className="check" key={item.name}><input type="checkbox" name="recommendedAddons" value={item.name} checked={recommended.includes(item.name)} disabled={!recommended.includes(item.name)&&recommended.length>=4} onChange={e=>setRecommended(e.target.checked?[...recommended,item.name]:recommended.filter(name=>name!==item.name))}/>{item.label||item.name} · {item.price} QAR</label>)}</fieldset>
      <label className="check">
        <input name="hidden" type="checkbox" defaultChecked={Boolean(pkg.hidden)} /> Hide from customer site
      </label>
      <button className="button small dark" type="submit" disabled={pending}>Save package</button>
      <FormNote state={state} />
    </form>
  );
}

export function CustomForm({ custom, version }: { custom: CustomMenu; version: number }) {
  const [state, action, pending] = useActionState(saveCustomAction, null satisfies DeskFormState);
  return (
    <form action={action} className="panel admin-form custom-pricing">
      <h2>Build-your-own pricing</h2>
      <p className="muted">Changes apply to new requests.</p>
      <input type="hidden" name="version" value={version} />
      <div className="field-grid">
        {(['basics', 'features', 'seating'] as const).flatMap((key) => custom[key].map((item, index) => (
          <Money key={`${key}-${item.name}`} label={`${item.name} (QAR)`} name={`${key}-${index}`} value={item.price} />
        )))}
        <Money label="Service & staff (QAR)" name="service" value={custom.service} />
        <Money label="Games bundle (QAR)" name="games" value={custom.games} />
        <Money label="Extra chair (QAR)" name="chair" value={custom.chair} />
        <h3 className="full">Delivery fees for all packages</h3>
        <Money label="Doha (QAR)" name="inside" value={custom.inside} />
        <Money label="Outside Doha (QAR)" name="outside" value={custom.outside} />
      </div>
      <button className="button small dark" type="submit" disabled={pending}>Save build-your-own prices</button>
      <FormNote state={state} />
    </form>
  );
}

function Money({ label, name, value }: { label: string; name: string; value: number }) {
  return (
    <label className="field">
      {label}
      <input name={name} type="number" min={0} max={100000} step={1} required defaultValue={value} />
    </label>
  );
}

function FormNote({ state }: { state: DeskFormState }) {
  if (!state) return null;
  return <p className={state.ok ? 'notice' : 'notice warn'} role={state.ok ? 'status' : 'alert'}>{state.message}</p>;
}
