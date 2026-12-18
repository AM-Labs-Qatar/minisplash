'use client';

import { useEffect, type MouseEvent } from 'react';

// Save only the position and disclosure state, never customer data or search text.
export function useListPosition(list: 'bookings' | 'invoices') {
  const key = 'minisplash.return.' + list;
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(key);
      if (!saved || !document.referrer.startsWith(location.origin + '/staff/' + list + '/')) return;
      const { y, expanded } = JSON.parse(saved);
      const filters = document.querySelector<HTMLDetailsElement>('.booking-filters-more');
      if (filters) filters.open = Boolean(expanded);
      const frame = requestAnimationFrame(() => {
        window.scrollTo(0, y);
        try { sessionStorage.removeItem(key); } catch { /* Storage may be disabled. */ }
      });
      return () => cancelAnimationFrame(frame);
    } catch { /* Native browser restoration is still available. */ }
  }, [key, list]);

  return (event: MouseEvent<HTMLElement>) => {
    const link = (event.target as Element).closest('a');
    if (!link?.pathname.startsWith('/staff/' + list + '/') || event.metaKey || event.ctrlKey || event.shiftKey) return;
    try {
      sessionStorage.setItem(key, JSON.stringify({
        y: window.scrollY,
        expanded: Boolean(event.currentTarget.querySelector('.booking-filters-more[open]')),
      }));
    } catch { /* Storage is optional. */ }
  };
}
