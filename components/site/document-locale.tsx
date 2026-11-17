'use client';

import { useLayoutEffect } from 'react';
import { dirFor, type AppLocale } from '../../lib/i18n/config';

export function DocumentLocale({ locale }: { locale: AppLocale }) {
  useLayoutEffect(() => {
    // The shared root layout stays mounted during client-side navigation.
    document.documentElement.lang = locale;
    document.documentElement.dir = dirFor(locale);
    document.body.classList.toggle('locale-ar', locale === 'ar');
  }, [locale]);

  return null;
}
