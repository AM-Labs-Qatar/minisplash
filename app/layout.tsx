import type { ReactNode } from 'react';
import '../styles/global.css';
import '../styles/party.css';
import '../styles/landing.css';
import '../styles/booking.css';

export const metadata = {
  title: 'Mini Splash · The backyard party club',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
