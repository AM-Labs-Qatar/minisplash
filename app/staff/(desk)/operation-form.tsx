'use client';

import { useActionState, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useActionToast } from '../../../components/ui/toast';
import { runOperation } from './operations-actions';

export function OperationForm({ id, operation, bookingId, version, label, submitDisabled = false, disabledReason, confirmation, children }: {
  id?: string; operation: string; bookingId?: string; version?: number; label: string; submitDisabled?: boolean; disabledReason?: string; confirmation?: string; children?: ReactNode;
}) {
  const [operationId, setOperationId] = useState(() => id ?? crypto.randomUUID());
  const [result, action, pending] = useActionState(async (previous: Awaited<ReturnType<typeof runOperation>>, form: FormData) => {
    const result = await runOperation(previous, form);
    if (result?.ok) setOperationId(crypto.randomUUID());
    return result;
  }, null as Awaited<ReturnType<typeof runOperation>>);
  const confirmDialog = useRef<HTMLDialogElement>(null);
  const confirmed = useRef(false);
  const reasonId = useId();
  const error = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (result && !result.ok) error.current?.focus();
  }, [result]);
  useActionToast(result?.ok ? result : null);
  return (
    <form className="ops-form" data-operation={operation} action={action}
      onReset={event => event.preventDefault()}
      onSubmit={event => {
        if (operation === 'stock-details' && !confirmation &&
          event.currentTarget.querySelector('input:is([name=removeInventoryPhoto],[name=removeImage]):checked') &&
          !window.confirm('Remove the selected images when saving this item? Upload them again to restore them.')) {
          event.preventDefault();
          return;
        }
        if (confirmation && !confirmed.current) {
          event.preventDefault();
          confirmDialog.current?.showModal();
        }
        confirmed.current = false;
      }}>
      <input type="hidden" name="operationId" value={operationId} />
      <input type="hidden" name="operation" value={operation} />
      {bookingId && <input type="hidden" name="bookingId" value={bookingId} />}
      {version != null && <input type="hidden" name="expectedVersion" value={version} />}
      <div key={operationId} className="ops-form-fields">{children}</div>
      {result && !result.ok && <div ref={error} className="operation-error" role="alert" tabIndex={-1}><strong>Couldn’t save</strong><p>{result.message}</p></div>}
      <div className="ops-submit">
        {submitDisabled && disabledReason && <small id={reasonId} role="status">{disabledReason}</small>}
        <button type="submit" className={confirmation ? 'button small danger-action' : 'button small dark'}
          aria-describedby={submitDisabled && disabledReason ? reasonId : undefined} disabled={pending || submitDisabled}>
          {pending ? 'Saving…' : label}
        </button>
      </div>
      {confirmation && <dialog className="confirm-action" ref={confirmDialog} aria-labelledby={reasonId + '-title'} aria-describedby={reasonId + '-body'}>
        <h2 id={reasonId + '-title'}>{label}?</h2>
        <p id={reasonId + '-body'}>{confirmation}</p>
        <div>
          <button type="button" className="button light" autoFocus onClick={() => confirmDialog.current?.close()}>Go back</button>
          <button type="button" className="button danger-action" onClick={event => {
            const form = event.currentTarget.form;
            confirmDialog.current?.close();
            confirmed.current = true;
            form?.requestSubmit();
            confirmed.current = false;
          }}>{label}</button>
        </div>
      </dialog>}
    </form>
  );
}
