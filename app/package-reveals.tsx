'use client';

import { useEffect } from 'react';

const REVEAL = 'package-reveal';
const ARRIVED = 'package-arrived';
const TARGETS = '.party-card, .booking-guide li';

function markArrived(node: Element) {
  if (node.classList.contains(ARRIVED)) return;
  node.classList.add(ARRIVED);
}

export function PackageReveals() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!('IntersectionObserver' in window)) return;

    const nodes = Array.from(document.querySelectorAll(TARGETS));
    for (const node of nodes) {
      node.classList.remove(ARRIVED, REVEAL);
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

    // First paint / already-in-view: IO can miss a frame after we hide the nodes.
    const catchUp = () => {
      const viewBottom = window.innerHeight;
      for (const node of nodes) {
        if (node.classList.contains(ARRIVED)) continue;
        const box = node.getBoundingClientRect();
        if (box.bottom > 0 && box.top < viewBottom) {
          markArrived(node);
          observer.unobserve(node);
        }
      }
    };
    const frame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(catchUp);
    });

    // After View packages scroll ends, settle any cards now in view without fighting the scroll.
    window.addEventListener('minisplash:smooth-scroll-end', catchUp);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('minisplash:smooth-scroll-end', catchUp);
      observer.disconnect();
      for (const node of nodes) node.classList.remove(REVEAL, ARRIVED);
    };
  }, []);

  return null;
}
