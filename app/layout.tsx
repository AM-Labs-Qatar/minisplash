import type { ReactNode } from 'react';
import '../style.css';
import '../party.css';
import './landing.css';
import './restored.css';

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
