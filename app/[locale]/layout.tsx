import type { ReactNode } from 'react';
import { DocumentLocale } from '../../components/site/document-locale';
import { LOCALES } from '../../lib/i18n/config';
import { requireLocale } from './locale';

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const locale = requireLocale((await params).locale);
  return <><DocumentLocale locale={locale} />{children}</>;
}
