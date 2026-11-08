import type { ReactNode } from 'react';
import { Icon } from '../icons';

export function BookFrame({ children }: { children: ReactNode }) {
  return (
    <div className="shell club customer-shell">
      <a className="skip" href="#main-content">Skip to content</a>
      <header className="top">
        <div className="wrap top-inner">
          <a className="brand" href="/" aria-label="Mini Splash home">
            <img src="/assets/brand-logo.png" alt="" width={350} height={322} />
          </a>
          <nav className="navigation" aria-label="Main menu">
            <a href="/#packages">Packages</a>
            <a href="/#how">How it works</a>
            <a className="button small dark" href="/#packages">Plan a party <Icon name="arrow" /></a>
          </nav>
        </div>
      </header>
      {children}
      <footer className="foot">
        <div className="wrap">
          <a className="brand" href="/" aria-label="Mini Splash home">
            <img src="/assets/brand-logo.png" alt="" width={350} height={322} />
          </a>
          <p>Big fun for little people · Qatar</p>
        </div>
      </footer>
    </div>
  );
}
