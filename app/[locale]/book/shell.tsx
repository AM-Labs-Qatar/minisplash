import { Footer } from '../../../components/site/footer';
import { SiteHeader } from '../../../components/site/site-header';
import type { ReactNode } from 'react';
import type { AppLocale } from '../../../lib/i18n/config';

export function BookFrame({ children, locale, pathname }: { children: ReactNode; locale: AppLocale; pathname: string }) {
  return (
    <div className="shell club customer-shell">
      <SiteHeader locale={locale} pathname={pathname} />
      {children}
      <Footer locale={locale} />
    </div>
  );
}
