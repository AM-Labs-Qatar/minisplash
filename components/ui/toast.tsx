'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export type ToastTone = 'ok' | 'warn';

type ToastItem = {
  id: string;
  message: string;
  tone: ToastTone;
};

type ToastApi = {
  push: (message: string, tone?: ToastTone) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

const HOLD_MS = 3200;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const push = useCallback(
    (message: string, tone: ToastTone = 'ok') => {
      const text = message.trim();
      if (!text) return;
      const id = crypto.randomUUID();
      setItems((current) => [...current.slice(-3), { id, message: text, tone }]);
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), HOLD_MS),
      );
    },
    [dismiss],
  );

  useEffect(
    () => () => {
      for (const timer of timers.current.values()) clearTimeout(timer);
      timers.current.clear();
    },
    [],
  );

  const api = useMemo(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toast-host" aria-live="polite" aria-relevant="additions">
        {items.map((item) => (
          <div
            key={item.id}
            className={item.tone === 'ok' ? 'toast toast-ok' : 'toast toast-warn'}
            role={item.tone === 'ok' ? 'status' : 'alert'}
          >
            <span>{item.message}</span>
            <button type="button" className="toast-dismiss" aria-label="Dismiss" onClick={() => dismiss(item.id)}>
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToast requires ToastProvider');
  return api;
}

/** Fire a toast when a server-action form state updates. */
export function useActionToast(state: { ok: boolean; message: string } | null) {
  const { push } = useToast();
  const seen = useRef<typeof state>(null);
  useEffect(() => {
    if (!state || state === seen.current) return;
    seen.current = state;
    push(state.message, state.ok ? 'ok' : 'warn');
  }, [state, push]);
}
