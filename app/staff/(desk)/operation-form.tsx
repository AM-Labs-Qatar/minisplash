'use client';

import { useActionState, useState, type ReactNode } from 'react';
import { useActionToast } from '../../../components/ui/toast';
import { runOperation } from './operations-actions';

export function OperationForm({ id, operation, bookingId, version, label, children }: {
  id?: string; operation: string; bookingId?: string; version?: number; label: string; children?: ReactNode;
}) {
  const [operationId] = useState(() => id ?? crypto.randomUUID());
  const [result, action, pending] = useActionState(runOperation, null);
  useActionToast(result);
  return (
    <form className="ops-form" action={action}>
      <input type="hidden" name="operationId" value={operationId} />
      <input type="hidden" name="operation" value={operation} />
      {bookingId && <input type="hidden" name="bookingId" value={bookingId} />}
      {version != null && <input type="hidden" name="expectedVersion" value={version} />}
      {children}
      <button type="submit" className="button small dark" disabled={pending}>
        {pending ? 'Saving…' : label}
      </button>
    </form>
  );
}
