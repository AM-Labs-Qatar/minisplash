import { describe, expect, it } from 'vitest';
import { localeFromPathname, stripLocalePrefix, switchLocalePath, withLocale } from './path';

describe('locale paths', () => {
  it('strips a locale prefix and leaves an unprefixed path alone', () => {
    expect(stripLocalePrefix('/ar/book')).toBe('/book');
    expect(stripLocalePrefix('/ar/book/lets')).toBe('/book/lets');
    expect(stripLocalePrefix('/ar')).toBe('/');
    expect(stripLocalePrefix('/book')).toBe('/book');
    expect(stripLocalePrefix('/')).toBe('/');
    expect(stripLocalePrefix('/en/book')).toBe('/book');
    expect(stripLocalePrefix('/en')).toBe('/');
    expect(stripLocalePrefix('/arabic')).toBe('/arabic');
    expect(stripLocalePrefix('/policy')).toBe('/policy');
  });

  it('keeps english unprefixed and prefixes arabic', () => {
    expect(withLocale('/book', 'en')).toBe('/book');
    expect(withLocale('/', 'en')).toBe('/');
    expect(withLocale('/policy', 'en')).toBe('/policy');
    expect(withLocale('/book', 'ar')).toBe('/ar/book');
    expect(withLocale('/', 'ar')).toBe('/ar');
    expect(withLocale('/ar/book', 'en')).toBe('/book');
    expect(withLocale('/en/policy', 'ar')).toBe('/ar/policy');
    expect(withLocale('/book/lets', 'ar')).toBe('/ar/book/lets');
  });

  it('switches the locale while preserving the path', () => {
    expect(switchLocalePath('/book/lets', 'ar')).toBe('/ar/book/lets');
    expect(switchLocalePath('/ar/book/lets', 'en')).toBe('/book/lets');
    expect(switchLocalePath('/', 'ar')).toBe('/ar');
    expect(switchLocalePath('/ar', 'en')).toBe('/');
    expect(switchLocalePath('/ar/policy', 'en')).toBe('/policy');
    expect(switchLocalePath('/policy', 'ar')).toBe('/ar/policy');
  });

  it('reads arabic only from a leading /ar segment', () => {
    expect(localeFromPathname('/ar')).toBe('ar');
    expect(localeFromPathname('/ar/book')).toBe('ar');
    expect(localeFromPathname('/ar/book/lets')).toBe('ar');
    expect(localeFromPathname('/')).toBe('en');
    expect(localeFromPathname('/book')).toBe('en');
    expect(localeFromPathname('/en')).toBe('en');
    expect(localeFromPathname('/en/book')).toBe('en');
    expect(localeFromPathname('/arabic')).toBe('en');
  });
});
