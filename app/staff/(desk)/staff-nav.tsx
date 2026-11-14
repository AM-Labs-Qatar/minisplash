'use client';

import Link from 'next/link';
import {Icon} from '../../../components/ui/icons';
import { usePathname } from 'next/navigation';

const LINKS = [
  ['/staff/overview', 'Overview'],
  ['/staff/invoices', 'Invoices'],
  ['/staff/inventory', 'Inventory'],
  ['/staff/bookings', 'Bookings'],
  ['/staff/packages', 'Packages'],
  ['/staff/availability', 'Availability'],
] as const;

export function StaffNav() {
  const path = usePathname();
  return (
    <nav className="staff-nav" aria-label="Staff">
      {LINKS.map(([href, label]) => (
        <Link key={href} href={href} aria-current={(path === href || path.startsWith(href + '/')) ? 'page' : undefined}>
          <Icon name={label==='Bookings'?'people':label==='Packages'?'sparkle':'clock'}/>{label}
        </Link>
      ))}
    </nav>
  );
}
