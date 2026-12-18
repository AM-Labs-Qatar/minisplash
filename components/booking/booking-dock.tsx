'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';

/** Reserve exactly the space the fixed action bar occupies, including safe areas and hints. */
export function BookingDock({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const dock = ref.current;
    if (!dock) return;
    const root = document.documentElement;
    const update = () => root.style.setProperty('--booking-dock-height', `${Math.ceil(dock.getBoundingClientRect().height)}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(dock);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--booking-dock-height');
    };
  }, []);

  return <div ref={ref} className="booking-dock">{children}</div>;
}
