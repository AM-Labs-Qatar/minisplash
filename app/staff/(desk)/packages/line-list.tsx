'use client';

import { useMemo, useState } from 'react';
import { matchesItem } from '../item-search';

/** Toggle multi-pick of short names, submitted as newline-separated text. */
export function LineList({
  name,
  label,
  hint,
  initial,
  options,
  required,
  maxLength = 1200,
}: {
  name: string;
  label: string;
  hint?: string;
  initial: string[];
  options: string[];
  required?: boolean;
  maxLength?: number;
}) {
  const [lines, setLines] = useState(() => initial.filter(Boolean));
  const [query, setQuery] = useState('');
  const selected = useMemo(() => new Set(lines), [lines]);
  const joined = lines.join('\n');
  const visible = useMemo(
    () => options.filter((option) => matchesItem(option, query)),
    [options, query],
  );

  function toggle(option: string) {
    setLines((current) => {
      if (current.includes(option)) return current.filter((item) => item !== option);
      const next = [...current, option].join('\n');
      if (next.length > maxLength) return current;
      return [...current, option];
    });
  }

  return (
    <div className="pkg-lines">
      <div className="pkg-lines-head">
        <span>{label}{lines.length ? ` · ${lines.length}` : ''}</span>
        {hint ? <small>{hint}</small> : null}
      </div>
      <input type="hidden" name={name} value={joined} aria-required={required || undefined} />
      {options.length > 8 ? (
        <label className="field">Filter items<input
          className="pkg-lines-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter items…"
          aria-label={`Filter ${label.toLowerCase()}`}
        /></label>
      ) : null}
      <div className="pkg-recommend" role="group" aria-label={label}>
        {visible.map((option) => {
          const on = selected.has(option);
          return (
            <button
              key={option}
              type="button"
              className={on ? 'pkg-pick on' : 'pkg-pick'}
              aria-pressed={on}
              onClick={() => toggle(option)}
            >
              {option}
            </button>
          );
        })}
        {!visible.length ? <p className="muted pkg-hint">No matches. Clear the search to see all options.</p> : null}
      </div>
    </div>
  );
}
