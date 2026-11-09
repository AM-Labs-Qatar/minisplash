'use client';

import { useEffect } from 'react';

const DURATION_MS = 900;

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function scrollToId(id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  const top = target.getBoundingClientRect().top + window.scrollY - 12;
  if (prefersReducedMotion()) {
    window.scrollTo(0, top);
    return;
  }
  const startY = window.scrollY;
  const distance = top - startY;
  if (Math.abs(distance) < 2) return;
  const start = performance.now();
  const ease = (t: number) => 1 - Math.pow(1 - t, 3);
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / DURATION_MS);
    window.scrollTo(0, startY + distance * ease(t));
    if (t < 1) window.requestAnimationFrame(step);
  };
  window.requestAnimationFrame(step);
}

export function SmoothPackages() {
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (hash === 'packages' || hash === 'how') {
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
      if (!nav || nav.type === 'reload') {
        history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
        window.scrollTo(0, 0);
      }
    }

    function onClick(event: MouseEvent) {
      const link = (event.target as Element | null)?.closest?.('a[href="#packages"], a[href="#how"]');
      if (!(link instanceof HTMLAnchorElement)) return;
      const id = link.hash.slice(1);
      if (id !== 'packages' && id !== 'how') return;
      event.preventDefault();
      scrollToId(id);
    }
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);

  return null;
}
