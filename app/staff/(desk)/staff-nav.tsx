'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ROLE_LABELS, type StaffIdentity } from '../../../lib/staff/roles';
import { Icon } from '../../../components/ui/icons';

const LINKS = [
  ['/staff/schedule', 'My schedule', 'calendar'],
  ['/staff/overview', 'Overview', 'dashboard'],
  ['/staff/bookings', 'Bookings', 'people'],
  ['/staff/invoices', 'Invoices', 'invoice'],
  ['/staff/inventory', 'Inventory', 'stock'],
  ['/staff/packages', 'Packages', 'sparkle'],
  ['/staff/availability', 'Availability', 'calendar'],
  ['/staff/users', 'Users', 'people'],
] as const;

function StaffBrand({ id, onNavigate, staff }: { id?: string; onNavigate?: () => void; staff: StaffIdentity }) {
  return (
    <Link id={id} className="staff-brand" href={staff.role === 'management' ? '/staff/overview' : '/staff/schedule'} onClick={onNavigate}>
      <img src="/assets/brand-logo.png" alt="Mini Splash" />
      <span>Staff Workspace</span>
    </Link>
  );
}

function StaffLinks({ path, signOut, onNavigate, staff }: {
  staff: StaffIdentity;
  path: string;
  signOut: ReactNode;
  onNavigate?: () => void;
}) {
  return <>
    <nav className="staff-menu-links" aria-label="Staff">
      {LINKS.filter(([href]) => staff.role === 'management' || href === '/staff/schedule' || href === '/staff/bookings' || (staff.role === 'setup-team' && href === '/staff/inventory')).map(([href, label, icon]) => (
        <Link key={href} href={href} onClick={onNavigate}
          aria-current={path === href || path.startsWith(href + '/') ? 'page' : undefined}>
          <Icon name={icon} />
          <span>{href === '/staff/schedule' && staff.role === 'management' ? 'Team schedule' : label}</span>
        </Link>
      ))}
    </nav>
    <div className="staff-menu-footer">
      <div className="staff-identity"><strong>{staff.name}</strong><small>{ROLE_LABELS[staff.role]} · @{staff.username}</small></div>
      <a href="/" target="_blank" rel="noopener noreferrer">
        <Icon name="externalLink" />
        <span>Open customer website</span>
      </a>
      {signOut}
    </div>
  </>;
}

export function StaffNavigation({ signOut, staff }: { signOut: ReactNode; staff: StaffIdentity }) {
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
        <StaffBrand staff={staff} />
        <StaffLinks staff={staff} path={path} signOut={signOut} />
      </div>
    </aside>
    <header className="staff-topbar">
      <div className="staff-topbar-inner">
        <button className="staff-menu-toggle" type="button" aria-label="Open staff navigation"
          aria-haspopup="dialog" aria-controls="staff-navigation" aria-expanded={open}
          onClick={() => { dialog.current?.showModal(); setOpen(true); }}>
          <Icon name="menu" />
        </button>
        <StaffBrand staff={staff} />
        <a className="staff-quick" href="/staff/bookings"><Icon name="people" />Bookings</a>
      </div>
    </header>
    <dialog id="staff-navigation" className="staff-menu" ref={dialog} aria-labelledby="staff-menu-title"
      onClose={() => setOpen(false)}
      onClick={event => { if (event.target === event.currentTarget) closeMenu(); }}>
      <div className="staff-menu-content">
        <div className="staff-menu-head">
          <StaffBrand staff={staff} id="staff-menu-title" onNavigate={closeMenu} />
          <button type="button" className="staff-menu-toggle" aria-label="Close staff navigation" autoFocus
            onClick={closeMenu}>
            <Icon name="close" />
          </button>
        </div>
        <StaffLinks staff={staff} path={path} signOut={signOut} onNavigate={closeMenu} />
      </div>
    </dialog>
  </>;
}
