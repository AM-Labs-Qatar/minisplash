'use client';

import { useEffect, useRef, type ReactNode } from 'react';

export function PackingProgress({ packing, deliveredNext, children }: {
  packing: boolean;
  deliveredNext: boolean;
  children: ReactNode;
}) {
  const wasPacking = useRef(packing);
  const section = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (wasPacking.current && deliveredNext) {
      const next = section.current?.querySelector<HTMLButtonElement>('button[type="submit"]');
      next?.focus({ preventScroll: true });
      next?.scrollIntoView({
        block: 'center',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    }
    wasPacking.current = packing;
  }, [packing, deliveredNext]);

  return <div ref={section}>{children}</div>;
}
