import { type AppLocale, LOCALES } from './config';

function normalized(pathname: string): string {
  return pathname.startsWith('/') ? pathname : `/${pathname}`;
}

export function stripLocalePrefix(pathname: string): string {
  const path = normalized(pathname);
  for (const locale of LOCALES) {
    if (path === `/${locale}`) return '/';
    if (path.startsWith(`/${locale}/`)) return path.slice(locale.length + 1);
  }
  return path;
}

export function withLocale(pathname: string, locale: AppLocale): string {
  const bare = stripLocalePrefix(pathname);
  if (locale === 'en') return bare;
  return bare === '/' ? '/ar' : `/ar${bare}`;
}

export function switchLocalePath(pathname: string, next: AppLocale): string {
  return withLocale(pathname, next);
}

export function localeFromPathname(pathname: string): AppLocale {
  const path = normalized(pathname);
  return path === '/ar' || path.startsWith('/ar/') ? 'ar' : 'en';
}
