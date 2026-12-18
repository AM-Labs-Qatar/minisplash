'use client';

import { Children, isValidElement, useEffect, useId, useRef, useState, type ReactNode, type ChangeEvent } from 'react';
import type { AppLocale } from '../../lib/i18n/config';
import { messages, t } from '../../lib/i18n/messages';
import { Icon } from './icons';

type Props = {
  name?: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLSelectElement>) => void;
  children: ReactNode;
  /** Dialog title and aria-label. Defaults to the locale’s “Choose an option”. */
  label?: string;
  locale?: AppLocale;
  /** Trigger text when value is empty. Defaults to label. */
  placeholder?: string;
  invalid?: boolean;
  describedBy?: string;
  /** Show a filter field and narrow the option list as the guest types. */
  searchable?: boolean;
  /** Shown as the only choice when a search query matches nothing. */
  emptyFallback?: { value: string; label: string };
};

type OptionProps = { value?: string; label?: string; disabled?: boolean; children?: ReactNode };

function options(nodes: ReactNode, group = ''): { value: string; label: ReactNode; group: string; disabled: boolean }[] {
  return Children.toArray(nodes).flatMap((node) => {
    if (!isValidElement<OptionProps>(node)) return [];
    if (node.type === 'option') {
      return [{ value: String(node.props.value ?? ''), label: node.props.children, group, disabled: Boolean(node.props.disabled) }];
    }
    return options(node.props.children, node.type === 'optgroup' ? node.props.label ?? '' : group);
  });
}

function labeled(node: ReactNode): boolean {
  if (typeof node === 'string' || typeof node === 'number') return String(node).trim().length > 0;
  if (Array.isArray(node)) return node.some(labeled);
  return Boolean(node);
}

function labelText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(labelText).join(' ');
  if (isValidElement<{ children?: ReactNode }>(node)) return labelText(node.props.children);
  return '';
}

export function ThemedSelect({
  name,
  value,
  onChange,
  children,
  label,
  locale = 'en',
  placeholder,
  invalid = false,
  describedBy,
  searchable = false,
  emptyFallback,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const select = useRef<HTMLSelectElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const id = useId();
  const [query, setQuery] = useState('');
  const selectCopy = messages(locale).select;
  const title = label ?? selectCopy.choose;
  const searchLabel = t(selectCopy.searchLabel, { label: locale === 'ar' ? title : title.toLowerCase() });

  useEffect(() => {
    const node = dialog.current;
    const viewport = window.visualViewport;
    if (!node || !searchable || !viewport) return;

    // Keep the shell in the visible viewport (above the iOS keyboard).
    // Height comes from that viewport, never from how many options match.
    function place() {
      if (!node?.open) return;
      const margin = 12;
      const visible = viewport?.height ?? 0;
      if (visible <= 0) return;
      const available = visible - margin * 2;
      const roomy = Math.min(560, visible * 0.75);
      const height = Math.round(Math.min(available, Math.max(roomy, Math.min(available, 340))));
      const top = Math.round((viewport?.offsetTop ?? 0) + (visible - height) / 2);
      const heightPx = `${height}px`;
      const topPx = `${top}px`;
      if (node.style.getPropertyValue('--picker-height') !== heightPx) node.style.setProperty('--picker-height', heightPx);
      if (node.style.getPropertyValue('--picker-top') !== topPx) node.style.setProperty('--picker-top', topPx);
    }

    function onToggle() {
      if (node?.open) place();
      else {
        node?.style.removeProperty('--picker-height');
        node?.style.removeProperty('--picker-top');
      }
    }

    viewport.addEventListener('resize', place);
    viewport.addEventListener('scroll', place);
    node.addEventListener('toggle', onToggle);
    return () => {
      viewport.removeEventListener('resize', place);
      viewport.removeEventListener('scroll', place);
      node.removeEventListener('toggle', onToggle);
    };
  }, [searchable]);
  const items = options(children);
  // Keep an empty-value row only when it has copy (e.g. "No extra seating set").
  const choices = items.filter((item) => item.value !== '' || labeled(item.label));
  const selected = items.find((item) => item.value === value);
  const empty = !value;
  const trigger = empty ? (placeholder ?? title) : selected?.label ?? placeholder ?? title;
  const needle = query.trim().toLowerCase();
  const filtered = searchable && needle
    ? choices.filter((item) => `${labelText(item.label)} ${item.group}`.toLowerCase().includes(needle))
    : choices;
  const showFallback = Boolean(searchable && emptyFallback && needle && filtered.length === 0);
  const visible = showFallback && emptyFallback
    ? [{ value: emptyFallback.value, label: emptyFallback.label, group: '', disabled: false }]
    : filtered;

  function choose(next: string) {
    const element = select.current;
    if (element) {
      element.value = next;
      onChange({ target: element, currentTarget: element } as ChangeEvent<HTMLSelectElement>);
    }
    setQuery('');
    dialog.current?.close();
  }

  function open() {
    setQuery('');
    dialog.current?.showModal();
    if (searchable) {
      window.requestAnimationFrame(() => searchRef.current?.focus({ preventScroll: true }));
    }
  }

  return (
    <span className={`themed-select${invalid ? ' is-invalid' : ''}`}>
      <select ref={select} name={name} value={value} onChange={onChange} hidden aria-hidden="true" tabIndex={-1}>
        {children}
      </select>
      <button
        type="button"
        className={`select-trigger${empty ? ' is-placeholder' : ''}${invalid ? ' is-invalid' : ''}`}
        data-field={name}
        aria-label={title + (value ? " · " + labelText(trigger) : "")}
        aria-haspopup="dialog"
        aria-controls={id}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onClick={open}
      >
        {trigger}
        <Icon name="down" />
      </button>
      <dialog
        id={id}
        ref={dialog}
        className={searchable ? 'themed-options is-searchable' : 'themed-options'}
        aria-label={title}
        onClose={() => setQuery('')}
        onClick={(event) => {
          event.stopPropagation();
          if (event.target === dialog.current) dialog.current?.close();
        }}
      >
        <div className="select-heading">
          <p className="select-title">{title}</p>
          <button
            type="button"
            className="select-close"
            aria-label={selectCopy.close}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              dialog.current?.close();
            }}
          >
            <Icon name="close" />
          </button>
        </div>
        {searchable ? (
          <label className="select-search"><span>{searchLabel}</span>
            <input
              ref={searchRef}
              type="text"
              inputMode="search"
              enterKeyHint="search"
              role="searchbox"
              value={query}
              placeholder={selectCopy.searchAreas}
              aria-label={searchLabel}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  if (visible.length === 1 && !visible[0]!.disabled) choose(visible[0]!.value);
                }
              }}
            />
          </label>
        ) : null}
        <div className="select-options">
          {visible.map((item, index) => (
            <span key={item.value + index}>
              {item.group !== visible[index - 1]?.group && item.group ? <small>{item.group}</small> : null}
              <button
                type="button"
                disabled={item.disabled}
                aria-pressed={value === item.value}
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  choose(item.value);
                }}
              >
                <span className="option-row">{item.label}</span>
                {value === item.value ? <Icon name="check" /> : null}
              </button>
            </span>
          ))}
          {searchable && needle && !showFallback && visible.length === 0 ? (
            <p className="select-empty">{selectCopy.noMatch}</p>
          ) : null}
        </div>
      </dialog>
    </span>
  );
}
