'use client';

import { useEffect, useState } from 'react';
import { Icon } from './icons';

const SLIDES = [
  { name: 'Turbo Slide', image: '/assets/turbo-slide.png' },
  { name: 'Dodge & Drench', image: '/assets/dodge-drench.png' },
  { name: 'Candy Pool', image: '/assets/candy-pool.png' },
  { name: 'Castle Bounce', image: '/assets/castle-bounce.png' },
  { name: 'Big MiniSplash', image: '/assets/big-minisplash.png' },
];

export function HeroStage() {
  const [index, setIndex] = useState(0);
  const count = SLIDES.length;

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!media || media.matches) return undefined;
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % count);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [count]);

  const step = (direction: number) => {
    setIndex((current) => (current + direction + count) % count);
  };

  return (
    <div className="party-stage">
      <svg className="stage-sun" viewBox="0 0 200 200" aria-hidden="true">
        <path d="M100 6v26m0 136v26M6 100h26m136 0h26M34 34l19 19m94 94 19 19M34 166l19-19m94-94 19-19" stroke="currentColor" strokeWidth="8" strokeLinecap="round" />
        <circle cx="100" cy="100" r="57" fill="currentColor" />
        <path d="M74 96q4 9 9 0m34 0q4 9 9 0m-40 13q14 24 28 0" stroke="#55342d" strokeWidth="5" fill="none" strokeLinecap="round" />
      </svg>
      <span className="stage-star"><Icon name="sparkle" /></span>
      <span className="stage-drop"><Icon name="drop" /></span>
      <div className="product-stage" aria-live="polite">
        {SLIDES.map((slide, slideIndex) => (
          <figure className="hero-product" hidden={slideIndex !== index} key={slide.name}>
            <img src={slide.image} alt="" />
            <figcaption>{slide.name}</figcaption>
          </figure>
        ))}
      </div>
      <div className="stage-nav">
        <button type="button" onClick={() => step(-1)} aria-label="Previous product"><Icon name="previous" /></button>
        <span>{String(index + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}</span>
        <button type="button" onClick={() => step(1)} aria-label="Next product"><Icon name="next" /></button>
      </div>
      <button type="button" className="splash-button" aria-label="Make a splash"><Icon name="sparkle" /></button>
    </div>
  );
}
