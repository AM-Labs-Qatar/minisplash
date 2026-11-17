import { describe, expect, it } from 'vitest';
import { messages, t } from './messages';

function leafKeys(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix];
  return Object.entries(value).flatMap(([key, child]) => leafKeys(child, prefix ? `${prefix}.${key}` : key));
}

describe('messages', () => {
  it('uses the same keys in english and arabic', () => {
    const english = leafKeys(messages('en')).sort();
    const arabic = leafKeys(messages('ar')).sort();
    expect(arabic).toEqual(english);
    expect(english).toEqual(expect.arrayContaining([
      'languageSwitcher.label',
      'nav.planParty',
      'home.headlineLead',
      'home.insuranceNote',
      'hero.makeSplash',
      'policy.customerHeading',
      'landing.packageN',
      'wizard.headings.date',
      'wizard.errors.enterName',
      'dateEntry.seePackages',
      'done.invoice.title',
      'select.searchAreas',
    ]));
  });

  it('names the switcher and the party call to action in each language', () => {
    expect(messages('en').languageSwitcher).toEqual({ label: 'Language', en: 'EN', ar: 'عربي' });
    expect(messages('ar').languageSwitcher).toEqual({ label: 'اللغة', en: 'EN', ar: 'عربي' });
    expect(messages('en').nav.planParty).toBe('Plan a party');
    expect(messages('en').home.headlineLead).toBe('Make a ');
    expect(messages('en').home.headlineEm).toBe('splash');
    expect(messages('en').hero.makeSplash).toBe('Make a splash');
    expect(messages('ar').nav.packages).toBe('الباقات');
    expect(messages('ar').home.kicker).toBe('حفلات الأطفال في قطر');
    expect(messages('ar').policy.customerHeading).toBe('سياسة العملاء');
    expect(t(messages('en').landing.packageN, { n: 5 })).toBe('Package 5');
    expect(t(messages('ar').landing.packageN, { n: 5 })).toBe('الباقة 5');
    expect(t(messages('en').home.insuranceNote, { amount: '250 QAR' })).toBe('+ 250 QAR refundable insurance');
    expect(messages('en').wizard.headings.date).toBe('Choose a date');
    expect(messages('ar').wizard.headings.date).toBe('اختر التاريخ');
    expect(messages('ar').wizard.estimatedTotal).toBe('المجموع التقديري');
    expect(messages('en').done.confirmedBody).toBe('Your booking and invoice are confirmed.');
    expect(t('Keep {missing}', { amount: 1 })).toBe('Keep {missing}');
  });
});
