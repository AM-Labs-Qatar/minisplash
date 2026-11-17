'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import type { AppLocale } from '../../lib/i18n/config';
import { messages } from '../../lib/i18n/messages';
import { stripLocalePrefix, switchLocalePath } from '../../lib/i18n/path';

export function LocaleSwitcher({ locale, pathname }: { locale: AppLocale; pathname?: string }) {
  const pathFromRouter = usePathname();
  const searchParams = useSearchParams();
  const bare = stripLocalePrefix(pathname ?? pathFromRouter ?? '/');
  const query = searchParams?.toString();
  const suffix = query ? `?${query}` : '';
  const copy = messages(locale).languageSwitcher;
  return (
    <nav className="locale-switcher" aria-label={copy.label}>
      <Link
        scroll={false}
        className="locale-option"
        href={`${switchLocalePath(bare, 'en')}${suffix}`}
        prefetch={locale !== 'en'}
        hrefLang="en"
        lang="en"
        aria-current={locale === 'en' ? 'true' : undefined}
      >
        {copy.en}
      </Link>
      <Link
        scroll={false}
        className="locale-option"
        href={`${switchLocalePath(bare, 'ar')}${suffix}`}
        prefetch={locale !== 'ar'}
        hrefLang="ar"
        lang="ar"
        aria-current={locale === 'ar' ? 'true' : undefined}
      >
        {copy.ar}
      </Link>
    </nav>
  );
}
