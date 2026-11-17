import type { AppLocale } from '../config';
import { AREA_LABELS_AR } from './areas';
import { ITEM_LABELS_AR } from './items';
import { PACKAGE_LABELS_AR } from './packages';

const ARABIC_CATALOG: Record<string, string> = {};

for (const group of [PACKAGE_LABELS_AR, ITEM_LABELS_AR, AREA_LABELS_AR]) {
  for (const [key, value] of Object.entries(group)) {
    const previous = ARABIC_CATALOG[key];
    if (previous !== undefined && previous !== value) {
      throw new Error(`Arabic catalog key has two meanings: ${key}`);
    }
    ARABIC_CATALOG[key] = value;
  }
}

/** Arabic display for a stored English catalog key. English and unknown keys pass through. */
export function catalogLabel(locale: AppLocale, englishKey: string): string {
  if (locale !== 'ar') return englishKey;
  return ARABIC_CATALOG[englishKey] ?? englishKey;
}
