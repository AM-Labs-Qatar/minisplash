'use client';

import { useEffect } from 'react';

const DURATION_MS = 900;
const SCROLLING = 'is-smooth-scrolling';

let frame = 0;

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function stopScroll() {
  if (frame) {
    window.cancelAnimationFrame(frame);
    frame = 0;
  }
  document.documentElement.classList.remove(SCROLLING);
}

function scrollToId(id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  const top = Math.round(target.getBoundingClientRect().top + window.scrollY - 12);
  if (prefersReducedMotion()) {
    stopScroll();
    window.scrollTo(0, top);
    return;
  }
  const startY = window.scrollY;
  const distance = top - startY;
  if (Math.abs(distance) < 2) return;

  stopScroll();
  // Pause heavy reveal animations while the page is programmatically scrolling.
  document.documentElement.classList.add(SCROLLING);
  const start = performance.now();
  // Smooth ease-out; keep duration — round to whole pixels for steadier frames.
  const ease = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t);

  const step = (now: number) => {
    const t = Math.min(1, (now - start) / DURATION_MS);
    window.scrollTo(0, Math.round(startY + distance * ease(t)));
    if (t < 1) {
      frame = window.requestAnimationFrame(step);
      return;
    }
    frame = 0;
    document.documentElement.classList.remove(SCROLLING);
    window.dispatchEvent(new Event('minisplash:smooth-scroll-end'));
  };
  frame = window.requestAnimationFrame(step);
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

    function onInterrupt() {
      if (!document.documentElement.classList.contains(SCROLLING)) return;
      stopScroll();
      window.dispatchEvent(new Event('minisplash:smooth-scroll-end'));
    }

    document.addEventListener('click', onClick);
    window.addEventListener('wheel', onInterrupt, { passive: true });
    window.addEventListener('touchstart', onInterrupt, { passive: true });
    window.addEventListener('keydown', onInterrupt);
    return () => {
      document.removeEventListener('click', onClick);
      window.removeEventListener('wheel', onInterrupt);
      window.removeEventListener('touchstart', onInterrupt);
      window.removeEventListener('keydown', onInterrupt);
      stopScroll();
    };
  }, []);

  return null;
}
