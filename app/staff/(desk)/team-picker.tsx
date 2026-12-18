'use client';

import { useState } from 'react';

export function TeamPicker({ label, field, options, assigned, unavailable }: {
  label: string;
  field: string;
  options: { id: string; name: string; username: string }[];
  assigned: string[];
  unavailable: string[];
}) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(() => options.filter(user => assigned.includes(user.id)).map(user => user.id));
  const query = search.trim().toLowerCase();
  const matches = options.filter(user => (user.name + ' ' + user.username).toLowerCase().includes(query));

  return (
    <fieldset>
      <legend>{label} <span className="team-picker-count">{selected.length} selected</span></legend>
      {options.length > 5 && (
        <label className="field">Find staff<input className="team-picker-search" type="search" aria-label={`Find ${label.toLowerCase()}`} placeholder="Search by name" value={search} onChange={event => setSearch(event.target.value)} /></label>
      )}
      <div className="team-picker-options">
        {options.map(user => (
          <label className="team-check team-picker-option" key={user.id} hidden={!matches.includes(user)}>
            <input
              type="checkbox"
              name={field}
              value={user.id}
              checked={selected.includes(user.id)}
              onChange={event => {
                const checked = event.target.checked;
                setSelected(ids => checked ? [...ids, user.id] : ids.filter(id => id !== user.id));
              }}
            />
            <span><strong>{user.name}</strong><small>{user.username}</small></span>
          </label>
        ))}
        {!matches.length && <p className="muted">{options.length ? 'No matches. Try a name or username.' : 'No active staff for this role. Enable an account in Users.'}</p>}
      </div>
      {unavailable.length > 0 && <p className="notice warn">Unavailable staff will be removed when you save: {unavailable.join(', ')}.</p>}
    </fieldset>
  );
}
