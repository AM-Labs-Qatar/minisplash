'use client';

import { useEffect } from 'react';

const REVEAL = 'package-reveal';
const ARRIVED = 'package-arrived';
const SETTLED = 'package-settled';
const TARGETS = '.party-card, .booking-guide li';

function scrolling() {
  return document.documentElement.classList.contains('is-smooth-scrolling');
}

function markArrived(node: Element, quiet = false) {
  if (node.classList.contains(ARRIVED)) {
    if (quiet) node.classList.add(SETTLED);
    return;
  }
  node.classList.add(ARRIVED);
  // Quiet when View packages is mid-scroll so removing that mode does not restart a bounce.
  if (quiet || scrolling()) node.classList.add(SETTLED);
}

export function PackageReveals() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!('IntersectionObserver' in window)) return;

    const nodes = Array.from(document.querySelectorAll(TARGETS));
    for (const node of nodes) {
      node.classList.remove(ARRIVED, SETTLED, REVEAL);
      node.classList.add(REVEAL);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          markArrived(entry.target);
          observer.unobserve(entry.target);
        }
      },
      { threshold: [0, 0.12] },
    );

    for (const node of nodes) observer.observe(node);

    const catchUp = (quiet = false) => {
      const viewBottom = window.innerHeight;
      for (const node of nodes) {
        if (node.classList.contains(ARRIVED)) {
          if (quiet) node.classList.add(SETTLED);
          continue;
        }
        const box = node.getBoundingClientRect();
        if (box.bottom > 0 && box.top < viewBottom) {
          markArrived(node, quiet);
          observer.unobserve(node);
        }
      }
    };

    const frame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => catchUp(false));
    });

    const onScrollEnd = () => catchUp(true);
    window.addEventListener('minisplash:smooth-scroll-end', onScrollEnd);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('minisplash:smooth-scroll-end', onScrollEnd);
      observer.disconnect();
      for (const node of nodes) node.classList.remove(REVEAL, ARRIVED, SETTLED);
    };
  }, []);

  return null;
}
