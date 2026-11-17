import { notFound } from 'next/navigation';
import { isLocale, type AppLocale } from '../../lib/i18n/config';

export function requireLocale(value: string): AppLocale {
  if (!isLocale(value)) notFound();
  return value;
}
