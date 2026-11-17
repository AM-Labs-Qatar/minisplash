import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '../styles/global.css';
import '../styles/party.css';
import '../styles/booking.css';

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

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
