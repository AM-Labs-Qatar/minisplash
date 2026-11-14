'use client';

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

export function StaffNav() {
  const path = usePathname();
  return (
    <nav className="staff-nav" aria-label="Staff">
      {LINKS.map(([href, label, icon]) => (
        <Link key={href} href={href} aria-current={path === href || path.startsWith(href + '/') ? 'page' : undefined}>
          <Icon name={icon} />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}
