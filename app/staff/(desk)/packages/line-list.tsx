'use client';

import { useState } from 'react';

/** Editable list of short names, submitted as newline-separated text. */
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
  const [draft, setDraft] = useState('');
  const joined = lines.join('\n');
  const choices = options.filter(option => !lines.includes(option));

  function add() {
    const next = draft.trim();
    if (!options.includes(next) || lines.includes(next)) {
      setDraft('');
      return;
    }
    if (joined.length + next.length + 1 > maxLength) return;
    setLines((current) => [...current, next]);
    setDraft('');
  }

  return (
    <div className="pkg-lines">
      <div className="pkg-lines-head">
        <span>{label}</span>
        {hint ? <small>{hint}</small> : null}
      </div>
      <input type="hidden" name={name} value={joined} aria-required={required || undefined} />
      <ul className="pkg-chip-list">
        {lines.map((line) => (
          <li key={line}>
            <span>{line}</span>
            <button
              type="button"
              className="pkg-chip-remove"
              aria-label={`Remove ${line}`}
              onClick={() => setLines((current) => current.filter((item) => item !== line))}
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      <div className="pkg-line-add">
        <select value={draft} aria-label={`Add to ${label}`} onChange={(event) => setDraft(event.target.value)}>
          <option value="">{choices.length ? 'Choose an inventory item' : 'No available items to add'}</option>
          {choices.map(option => <option key={option} value={option}>{option}</option>)}
        </select>
        <button type="button" className="button small light" onClick={add} disabled={!draft}>
          Add
        </button>
      </div>
    </div>
  );
}
