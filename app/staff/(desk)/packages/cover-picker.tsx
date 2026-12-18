'use client';

import { useState } from 'react';
import type { PartyPackage } from '../../../../lib/domain/catalog';
import { packageCoverFor } from '../../../../lib/marketing/landing';
import { matchesItem } from '../item-search';
import { PhotoField } from '../photo-field';

export type CoverOption = { name: string; imageUrl: string };

export function CoverPicker({ pkg, options }: { pkg: PartyPackage; options: CoverOption[] }) {
  const [item, setItem] = useState(pkg.coverItem ?? '');
  const [replace, setReplace] = useState(false);
  const [uploadKey, setUploadKey] = useState(0);
  const [query, setQuery] = useState('');
  const images = Object.fromEntries(options.map(option => [option.name, option.imageUrl]));
  const cover = packageCoverFor({ ...pkg, coverItem: item, coverImageId: replace ? undefined : pkg.coverImageId }, images);
  const visible = options.filter(option => matchesItem(option.name, query));

  function choose(name: string) {
    setItem(name);
    setReplace(true);
    setUploadKey(key => key + 1);
  }

  return (
    <div className="pkg-cover">
      <input type="hidden" name="coverItem" value={item} />
      {replace && <input type="hidden" name="replaceCover" value="yes" />}
      <div className="pkg-cover-head">
        <span>Cover image</span>
        <button type="button" className="text-reset" onClick={() => choose('')}>Use default</button>
      </div>
      <div className="pkg-cover-preview">
        <img src={cover} alt={replace ? 'Selected cover' : 'Current package cover'} />
      </div>
      <PhotoField key={uploadKey} label="Upload a cover photo" buttonLabel="Choose photo" />
      {options.length > 0 && (
        <details className="pkg-cover-library">
          <summary>Choose from Inventory</summary>
          {options.length > 6 && (
            <label className="field">Filter cover photos<input
              className="pkg-lines-search"
              type="search"
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder="Filter photos…"
              aria-label="Filter cover photos"
            /></label>
          )}
          <div className="pkg-cover-grid">
            {visible.map(option => (
              <button
                key={option.name}
                type="button"
                aria-pressed={item === option.name && (replace || !pkg.coverImageId)}
                className="pkg-cover-tile"
                onClick={() => choose(option.name)}
              >
                <img src={option.imageUrl} alt="" />
                <span>{option.name}</span>
              </button>
            ))}
            {!visible.length && <p className="muted pkg-hint">No matches. Clear the search to see all options.</p>}
          </div>
        </details>
      )}
    </div>
  );
}
