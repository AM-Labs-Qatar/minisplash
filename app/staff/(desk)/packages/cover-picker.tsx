'use client';

import { useMemo, useState } from 'react';
import { matchesItem } from '../item-search';

export type CoverOption = { name: string; imageUrl: string };

/** Visual picker: package cover from inventory photos. */
export function CoverPicker({
  value,
  onChange,
  options,
  name = 'coverItem',
}: {
  value: string;
  onChange: (value: string) => void;
  options: CoverOption[];
  name?: string;
}) {
  const [query, setQuery] = useState('');
  const selected = options.find((option) => option.name === value);
  const visible = useMemo(
    () => options.filter((option) => matchesItem(option.name, query)),
    [options, query],
  );

  return (
    <div className="pkg-cover">
      <input type="hidden" name={name} value={value} />
      <div className="pkg-cover-head">
        <span>Cover image</span>
        {value ? (
          <button type="button" className="text-reset" onClick={() => onChange('')}>
            Clear
          </button>
        ) : null}
      </div>
      <div className="pkg-cover-preview" data-empty={!selected || undefined}>
        {selected ? (
          <img src={selected.imageUrl} alt="" />
        ) : (
          <p className="muted pkg-hint">Pick an inventory photo below. Shown on the booking site.</p>
        )}
        {selected ? <strong>{selected.name}</strong> : null}
      </div>
      {options.length > 6 ? (
        <input
          className="pkg-lines-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter photos…"
          aria-label="Filter cover photos"
        />
      ) : null}
      {!options.length ? (
        <p className="muted pkg-hint">Add item photos in Inventory first.</p>
      ) : (
        <div className="pkg-cover-grid" role="listbox" aria-label="Cover photos">
          {visible.map((option) => {
            const on = option.name === value;
            return (
              <button
                key={option.name}
                type="button"
                role="option"
                aria-selected={on}
                className={on ? 'pkg-cover-tile on' : 'pkg-cover-tile'}
                onClick={() => onChange(on ? '' : option.name)}
              >
                <img src={option.imageUrl} alt="" />
                <span>{option.name}</span>
              </button>
            );
          })}
          {!visible.length ? <p className="muted pkg-hint">No matches.</p> : null}
        </div>
      )}
    </div>
  );
}
