'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from '../../../components/ui/icons';

const LINKS = [
  ['/staff/overview', 'Overview', 'dashboard'],
  ['/staff/bookings', 'Bookings', 'people'],
  ['/staff/invoices', 'Invoices', 'invoice'],
  ['/staff/inventory', 'Inventory', 'stock'],
  ['/staff/packages', 'Packages', 'sparkle'],
  ['/staff/availability', 'Availability', 'calendar'],
] as const;

export function StaffNavigation({ signOut }: { signOut: ReactNode }) {
  const path = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    dialog.current?.close();
  }, [path]);

  return <>
    <header className="staff-topbar">
      <div className="staff-topbar-inner">
        <button className="staff-menu-toggle" type="button" aria-label="Open staff navigation"
          aria-haspopup="dialog" aria-controls="staff-navigation" aria-expanded={open}
          onClick={() => { dialog.current?.showModal(); setOpen(true); }}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
            <circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" />
          </svg>
        </button>
        <Link className="staff-brand" href="/staff/overview">
          <img src="/assets/brand-logo.png" alt="Mini Splash" /><span>Staff workspace</span>
        </Link>
      </div>
    </header>
    <dialog id="staff-navigation" className="staff-menu" ref={dialog} aria-labelledby="staff-menu-title"
      onClose={() => setOpen(false)}
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="staff-menu-content">
        <div className="staff-menu-head">
          <h2 id="staff-menu-title">Staff workspace</h2>
          <button type="button" className="staff-menu-toggle" aria-label="Close staff navigation"
            onClick={() => dialog.current?.close()}>×</button>
        </div>
        <nav className="staff-menu-links" aria-label="Staff">
          {LINKS.map(([href, label, icon]) => (
            <Link key={href} href={href}
              onClick={() => dialog.current?.close()}
              aria-current={path === href || path.startsWith(href + '/') ? 'page' : undefined}>
              <Icon name={icon} />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
        <div className="staff-menu-footer">
          <a href="/" target="_blank" rel="noopener noreferrer">Open customer website ↗</a>
          {signOut}
        </div>
      </div>
    </dialog>
  </>;
}
