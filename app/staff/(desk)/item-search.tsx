'use client';

import { useState, type ReactNode } from 'react';

export function matchesItem(text: string, query: string): boolean {
  return query.toLowerCase().trim().split(/\s+/).every(term => text.toLowerCase().includes(term));
}

export function ItemSearch({ value, onChange, label = 'Search items' }: {
  value: string; onChange: (value: string) => void; label?: string;
}) {
  return <label className="field">
    {label}
    <input type="search" value={value} onChange={event => onChange(event.target.value)} placeholder="Item name or SKU" />
  </label>;
}

export function SearchableItems({ rows, label, className }: { className?: string; rows: { id: string; text: string; content: ReactNode }[]; label?: string }) {
  const [query, setQuery] = useState('');
  return <>
    {rows.length > 4 && <ItemSearch value={query} onChange={setQuery} label={label} />}
    <div className={className}>{rows.map(row => <div key={row.id} hidden={!matchesItem(row.text, query)}>{row.content}</div>)}</div>
    {rows.length > 0 && !rows.some(row => matchesItem(row.text, query)) && <p role="status">No items match. <button type="button" className="text-reset" onClick={() => setQuery('')}>Clear search</button></p>}
  </>;
}

export function ItemSelect({ options, value, onChange, name, label = 'Choose an item', required }: {
  options: { value: string; label: string }[]; value: string; onChange: (value: string) => void;
  name?: string; label?: string; required?: boolean;
}) {
  const [query, setQuery] = useState('');
  const visible = options.filter(option => option.value === value || matchesItem(option.label + ' ' + option.value, query));
  return <div className="item-search-select">
    <ItemSearch value={query} onChange={setQuery} />
    <label className="field">{label}<select name={name} aria-label={label} required={required} value={value} onChange={event => onChange(event.target.value)}>
      <option value="">{label}</option>
      {visible.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select></label>
  </div>;
}
