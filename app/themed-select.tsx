'use client';

import { Children, isValidElement, useId, useRef, type ReactNode, type ChangeEvent } from 'react';
import { Icon } from './icons';

type Props = {
  name?: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLSelectElement>) => void;
  children: ReactNode;
  /** Dialog title and aria-label. Defaults to "Choose an option". */
  label?: string;
  /** Trigger text when value is empty. Defaults to label. */
  placeholder?: string;
  invalid?: boolean;
  describedBy?: string;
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

export function ThemedSelect({ name, value, onChange, children, label = 'Choose an option', placeholder, invalid = false, describedBy }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const select = useRef<HTMLSelectElement>(null);
  const id = useId();
  const items = options(children);
  // Keep an empty-value row only when it has copy (e.g. "No extra seating set").
  const choices = items.filter((item) => item.value !== '' || labeled(item.label));
  const selected = items.find((item) => item.value === value);
  const empty = !value;
  const trigger = empty ? (placeholder ?? label) : selected?.label ?? placeholder ?? label;

  function choose(next: string) {
    const element = select.current;
    if (element) {
      element.value = next;
      onChange({ target: element, currentTarget: element } as ChangeEvent<HTMLSelectElement>);
    }
    dialog.current?.close();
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
        aria-haspopup="dialog"
        aria-controls={id}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onClick={() => dialog.current?.showModal()}
      >
        {trigger}
        <Icon name="down" />
      </button>
      <dialog
        id={id}
        ref={dialog}
        className="themed-options"
        aria-label={label}
        onClick={(event) => {
          event.stopPropagation();
          if (event.target === dialog.current) dialog.current?.close();
        }}
      >
        <div className="select-heading">
          <p className="select-title">{label}</p>
          <button type="button" className="select-close" aria-label="Close options" onClick={() => dialog.current?.close()}>
            <Icon name="close" />
          </button>
        </div>
        <div className="select-options">
          {choices.map((item, index) => (
            <span key={item.value + index}>
              {item.group !== choices[index - 1]?.group && item.group ? <small>{item.group}</small> : null}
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
        </div>
      </dialog>
    </span>
  );
}
