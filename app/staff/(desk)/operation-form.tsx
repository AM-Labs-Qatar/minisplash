'use client';

import { useActionState, useState, type ReactNode } from 'react';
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
  useActionToast(result);
  return (
    <form className="ops-form" action={action}>
      <input type="hidden" name="operationId" value={operationId} />
      <input type="hidden" name="operation" value={operation} />
      {bookingId && <input type="hidden" name="bookingId" value={bookingId} />}
      {version != null && <input type="hidden" name="expectedVersion" value={version} />}
      <div key={operationId} className="ops-form-fields">{children}</div>
      {result && !result.ok && <p className="field-error" role="alert">{result.message}</p>}
      <button type="submit" className="button small dark" disabled={pending || submitDisabled}>
        {pending ? 'Saving…' : label}
      </button>
    </form>
  );
}
