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

function StaffBrand({ id, onNavigate }: { id?: string; onNavigate?: () => void }) {
  return (
    <Link id={id} className="staff-brand" href="/staff/overview" onClick={onNavigate}>
      <img src="/assets/brand-logo.png" alt="Mini Splash" />
      <span>Staff Workspace</span>
    </Link>
  );
}

function StaffLinks({ path, signOut, onNavigate }: {
  path: string;
  signOut: ReactNode;
  onNavigate?: () => void;
}) {
  return <>
    <nav className="staff-menu-links" aria-label="Staff">
      {LINKS.map(([href, label, icon]) => (
        <Link key={href} href={href} onClick={onNavigate}
          aria-current={path === href || path.startsWith(href + '/') ? 'page' : undefined}>
          <Icon name={icon} />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
    <div className="staff-menu-footer">
      <a href="/" target="_blank" rel="noopener noreferrer">
        <Icon name="externalLink" />
        <span>Open customer website</span>
      </a>
      {signOut}
    </div>
  </>;
}

export function StaffNavigation({ signOut }: { signOut: ReactNode }) {
  const path = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const closeMenu = () => dialog.current?.close();

  useEffect(() => {
    dialog.current?.close();
  }, [path]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => {
      if (desktop.matches) dialog.current?.close();
    };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  return <>
    <aside className="staff-desktop-sidebar" aria-label="Staff workspace">
      <div className="staff-menu-content">
        <StaffBrand />
        <StaffLinks path={path} signOut={signOut} />
      </div>
    </aside>
    <header className="staff-topbar">
      <div className="staff-topbar-inner">
        <button className="staff-menu-toggle" type="button" aria-label="Open staff navigation"
          aria-haspopup="dialog" aria-controls="staff-navigation" aria-expanded={open}
          onClick={() => { dialog.current?.showModal(); setOpen(true); }}>
          <Icon name="menu" />
        </button>
        <StaffBrand />
      </div>
    </header>
    <dialog id="staff-navigation" className="staff-menu" ref={dialog} aria-labelledby="staff-menu-title"
      onClose={() => setOpen(false)}
      onClick={event => { if (event.target === event.currentTarget) closeMenu(); }}>
      <div className="staff-menu-content">
        <div className="staff-menu-head">
          <StaffBrand id="staff-menu-title" onNavigate={closeMenu} />
          <button type="button" className="staff-menu-toggle" aria-label="Close staff navigation" autoFocus
            onClick={closeMenu}>
            <Icon name="close" />
          </button>
        </div>
        <StaffLinks path={path} signOut={signOut} onNavigate={closeMenu} />
      </div>
    </dialog>
  </>;
}
