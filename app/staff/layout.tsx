import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '../../styles/admin.css';
import { DocumentLocale } from '../../components/site/document-locale';

export const metadata: Metadata = {
  title: 'Mini Splash Staff',
  applicationName: 'Mini Splash Staff',
  manifest: '/staff/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'Splash Staff',
    statusBarStyle: 'default',
  },
  icons: {
    apple: { url: '/staff/staff-apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#fffdf6',
};

export default function StaffLayout({ children }: { children: ReactNode }) {
  return <><DocumentLocale locale="en" />{children}</>;
}
