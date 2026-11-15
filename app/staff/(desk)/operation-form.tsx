'use client';

import { useActionState, type ReactNode } from 'react';
import { runOperation } from './operations-actions';

export function OperationForm({ id, operation, bookingId, version, label, children }: {
  id: string; operation: string; bookingId?: string; version?: number; label: string; children?: ReactNode;
}) {
  const [result, action, pending] = useActionState(runOperation, null);
  return <form className="ops-form" action={action}>
    <input type="hidden" name="operationId" value={id} />
    <input type="hidden" name="operation" value={operation} />
    {bookingId && <input type="hidden" name="bookingId" value={bookingId} />}
    {version != null && <input type="hidden" name="expectedVersion" value={version} />}
    {children}
    <button type="submit" className="button small dark" disabled={pending}>{pending ? 'Saving…' : label}</button>
    {result && <p className={result.ok ? 'notice' : 'notice warn'} role={result.ok ? 'status' : 'alert'}>{result.message}</p>}
  </form>;
}
