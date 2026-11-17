'use client';

import { useEffect, useRef, useState } from 'react';
import type { AppLocale } from '../../lib/i18n/config';
import { catalogLabel } from '../../lib/i18n/catalog';
import { messages } from '../../lib/i18n/messages';
import { Icon } from '../ui/icons';

const SLIDES = [
  { name: 'Turbo Slide', image: '/assets/turbo-slide.png' },
  { name: 'Dodge & Drench', image: '/assets/dodge-drench.png' },
  { name: 'Candy Pool', image: '/assets/candy-pool.png' },
  { name: 'Castle Bounce', image: '/assets/castle-bounce.png' },
  { name: 'Big MiniSplash', image: '/assets/big-minisplash.png' },
];

export function HeroStage({ locale }: { locale: AppLocale }) {
  const hero = messages(locale).hero;
  const [index, setIndex] = useState(0);
  const count = SLIDES.length;
  const [playingOverride, setPlayingOverride] = useState<boolean | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const playing = playingOverride ?? !reducedMotion;

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(preference.matches);
    update();
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setIndex(current => (current + 1) % count), 3000);
    return () => window.clearTimeout(timer);
  }, [index, count, playing]);

  const touch=useRef<{x:number;y:number}|null>(null);
  const [burst,setBurst]=useState(0);
  const [notice,setNotice]=useState('');
  const step = (direction: number) => {
    setIndex((current) => (current + direction + count) % count);
  };

  return (
    <div className="party-stage" onTouchStart={event=>{if(event.touches.length!==1||(event.target as Element).closest('button,a')){touch.current=null;return;}const point=event.touches[0]!;touch.current={x:point.clientX,y:point.clientY};}} onTouchEnd={event=>{const start=touch.current;touch.current=null;const end=event.changedTouches[0];if(!start||!end)return;const dx=end.clientX-start.x,dy=end.clientY-start.y;if(Math.abs(dx)>=42&&Math.abs(dx)>Math.abs(dy)*1.3)step(dx<0?1:-1);}}>
      <svg className="stage-sun" viewBox="0 0 200 200" aria-hidden="true">
        <path d="M100 6v26m0 136v26M6 100h26m136 0h26M34 34l19 19m94 94 19 19M34 166l19-19m94-94 19-19" stroke="currentColor" strokeWidth="8" strokeLinecap="round" />
        <circle cx="100" cy="100" r="57" fill="currentColor" />
        <path d="M74 96q4 9 9 0m34 0q4 9 9 0m-40 13q14 24 28 0" stroke="#55342d" strokeWidth="5" fill="none" strokeLinecap="round" />
      </svg>
      <span className="stage-star"><Icon name="sparkle" /></span>
      <span className="stage-drop"><Icon name="drop" /></span>
      <div className="product-stage" aria-live={playing ? "off" : "polite"}>
        {SLIDES.map((slide, slideIndex) => (
          <figure className="hero-product" hidden={slideIndex !== index} key={slide.name}>
            <img src={slide.image} alt="" />
            <figcaption>{catalogLabel(locale, slide.name)}</figcaption>
          </figure>
        ))}
      </div>
      <div className="stage-nav">
        <button type="button" onClick={() => step(-1)} aria-label={hero.previous}><Icon name="previous" /></button>
        <span>{String(index + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}</span>
        <button type="button" onClick={() => step(1)} aria-label={hero.next}><Icon name="next" /></button>
        <button type="button" onClick={() => setPlayingOverride(!playing)} aria-label={playing ? hero.pause : hero.play}>
          <Icon name={playing ? 'pause' : 'play'} />
        </button>
      </div>
      <button type="button" className="splash-button" aria-label={hero.makeSplash} onClick={()=>{if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){setNotice(hero.splashNotice);window.setTimeout(()=>setNotice(''),2000);}else setBurst(current=>current+1);}}><Icon name="sparkle" /></button>
      {burst?<span key={burst} className="splash-burst" aria-hidden="true">{Array.from({length:12},(_,i)=><i key={i} style={{'--angle':`${i*30}deg`} as import('react').CSSProperties}/>)}</span>:null}
      <span className={notice?'stage-toast':''} role="status">{notice}</span>
    </div>
  );
}
