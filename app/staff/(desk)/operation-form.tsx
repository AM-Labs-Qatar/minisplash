'use client';

import { useActionState, useEffect, useRef, useState, type ReactNode } from 'react';
import { useActionToast } from '../../../components/ui/toast';
import { runOperation } from './operations-actions';

export function OperationForm({ id, operation, bookingId, version, label, submitDisabled = false, children }: {
  id?: string; operation: string; bookingId?: string; version?: number; label: string; submitDisabled?: boolean; children?: ReactNode;
}) {
  const [operationId, setOperationId] = useState(() => id ?? crypto.randomUUID());
  const [result, action, pending] = useActionState(async (previous: Awaited<ReturnType<typeof runOperation>>, form: FormData) => {
    const result = await runOperation(previous, form);
    if (result?.ok) setOperationId(crypto.randomUUID());
    return result;
  }, null as Awaited<ReturnType<typeof runOperation>>);
  const error = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (result && !result.ok) error.current?.focus();
  }, [result]);
  useActionToast(result?.ok ? result : null);
  return (
    <form className="ops-form" action={action}>
      <input type="hidden" name="operationId" value={operationId} />
      <input type="hidden" name="operation" value={operation} />
      {bookingId && <input type="hidden" name="bookingId" value={bookingId} />}
      {version != null && <input type="hidden" name="expectedVersion" value={version} />}
      <div key={operationId} className="ops-form-fields">{children}</div>
      {result && !result.ok && <div ref={error} className="operation-error" role="alert" tabIndex={-1}><strong>Couldn’t save</strong><p>{result.message}</p></div>}
      <button type="submit" className="button small dark" disabled={pending || submitDisabled}>
        {pending ? 'Saving…' : label}
      </button>
    </form>
  );
}
