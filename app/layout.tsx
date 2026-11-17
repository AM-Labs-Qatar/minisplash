import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { headers } from 'next/headers';
import '@fontsource/noto-sans-arabic/arabic-400.css';
import '@fontsource/noto-sans-arabic/arabic-700.css';
import '../styles/global.css';
import '../styles/party.css';
import '../styles/booking.css';
import { DEFAULT_LOCALE, dirFor, isLocale, LOCALE_HEADER, type AppLocale } from '../lib/i18n/config';

export const metadata: Metadata = {
  title: 'Mini Splash · The backyard party club',
  applicationName: 'Mini Splash',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'Mini Splash',
    statusBarStyle: 'default',
  },
  icons: {
    apple: { url: '/staff/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#fffaf0',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const headerStore = await headers();
  const raw = headerStore.get(LOCALE_HEADER);
  const locale: AppLocale = raw && isLocale(raw) ? raw : DEFAULT_LOCALE;
  return (
    <html lang={locale} dir={dirFor(locale)}>
      <body className={locale === 'ar' ? 'locale-ar' : undefined}>{children}</body>
    </html>
  );
}
