import { describe, expect, it } from 'vitest';
import { dataView, validDetails } from '../domain/booking';
import { displayPayment, displayQuoteLine, displayWizardMessage, formatHours } from './wizard-display';

describe('wizard display copy', () => {
  it('keeps English validation keys and translates them for Arabic', () => {
    const message = validDetails(dataView({}));
    expect(message).toBe('Enter your full name.');
    expect(displayWizardMessage('en', message)).toBe(message);
    expect(displayWizardMessage('ar', message)).toBe('أدخل اسمك الكامل.');
  });

  it('translates choice errors without renaming the catalog group', () => {
    const message = 'Choose exactly 1 for Tunnels.';
    expect(displayWizardMessage('en', message)).toBe(message);
    expect(displayWizardMessage('ar', message)).toBe('اختر 1 بالضبط لـ Tunnels.');
  });

  it('translates each sentence when the wizard joins errors', () => {
    const message = 'This package is unavailable for your date. Choose a listed seating set.';
    expect(displayWizardMessage('en', message)).toBe(message);
    expect(displayWizardMessage('ar', message)).toBe('هذه الباقة غير متاحة في تاريخك. اختر طقم جلوس من القائمة.');
  });

  it('leaves unknown text unchanged', () => {
    expect(displayWizardMessage('ar', 'Staff only')).toBe('Staff only');
    expect(displayPayment('en', 'Card online')).toBe('Card online');
    expect(displayPayment('ar', 'Card online')).toBe('بطاقة إلكترونية');
    expect(displayPayment('ar', 'Cash')).toBe('Cash');
  });

  it('translates known quote chrome and leaves the stored English key for everything else', () => {
    expect(displayQuoteLine('en', 'Refundable insurance')).toBe('Refundable insurance');
    expect(displayQuoteLine('ar', 'Refundable insurance')).toBe('تأمين مسترد');
    expect(displayQuoteLine('ar', 'Delivery to Al Sadd')).toBe('التوصيل إلى السد');
    expect(displayQuoteLine('en', 'Delivery to Al Sadd')).toBe('Delivery to Al Sadd');
    expect(displayQuoteLine('ar', '1 extra chair')).toBe('كرسي إضافي');
    expect(displayQuoteLine('en', '3 extra chairs')).toBe('3 extra chairs');
    expect(displayQuoteLine('ar', 'Mini Play')).toBe('لعب صغير');
    expect(displayQuoteLine('ar', 'Staff only')).toBe('Staff only');
  });

  it('formats hour counts in the active language', () => {
    expect(formatHours('en', 2, true)).toBe('from 2 hours');
    expect(formatHours('en', 4)).toBe('4 hours');
    expect(formatHours('ar', 2, true)).toBe('من ساعتين');
    expect(formatHours('ar', 4)).toBe('4 ساعات');
  });
});