import { NextResponse, type NextRequest } from 'next/server';
import { LOCALE_HEADER, type AppLocale } from './lib/i18n/config';
import { localeFromPathname, stripLocalePrefix } from './lib/i18n/path';

const SKIP_PREFIXES = [
  '/staff',
  '/api',
  '/inventory-image',
  '/_next',
  '/assets',
  '/manifest',
  '/favicon',
  '/book/invoice',
];

function isSkipped(pathname: string): boolean {
  const leaf = pathname.slice(pathname.lastIndexOf('/') + 1);
  if (leaf.includes('.')) return true;
  return SKIP_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function nextWithLocale(request: NextRequest, locale: AppLocale) {
  const headers = new Headers(request.headers);
  headers.set(LOCALE_HEADER, locale);
  return NextResponse.next({ request: { headers } });
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (isSkipped(pathname)) return nextWithLocale(request, 'en');

  if (pathname === '/en' || pathname.startsWith('/en/')) {
    const url = request.nextUrl.clone();
    url.pathname = stripLocalePrefix(pathname);
    return NextResponse.redirect(url, 308);
  }

  if (localeFromPathname(pathname) === 'ar') return nextWithLocale(request, 'ar');

  const url = request.nextUrl.clone();
  url.pathname = pathname === '/' ? '/en' : `/en${pathname}`;
  const headers = new Headers(request.headers);
  headers.set(LOCALE_HEADER, 'en');
  return NextResponse.rewrite(url, { request: { headers } });
}
