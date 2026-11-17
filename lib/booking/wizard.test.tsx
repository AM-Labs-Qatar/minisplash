import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DateEntry } from '../../app/[locale]/book/date-entry';
import { BookingWizard, DetailsStep } from '../../components/booking/wizard';
import { freshState, today } from '../domain/booking';
import { advanceWizard, formatPartyDate, newBookingId } from './wizard';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => undefined }),
}));

function futureDate(): string {
  const [year, month, day] = today().split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day + 40)).toISOString().slice(0, 10);
}

describe('booking wizard', () => {
  it('moves a chosen date to the items step', () => {
    const state = freshState();
    const pkg = state.packages.find((item) => item.id === 'mini');
    if (!pkg) throw new Error('missing Mini Play');
    expect(advanceWizard({ step: 'date', date: futureDate(), draft: {}, pkg, state })).toEqual({
      ok: true,
      step: 'items',
    });
  });

  it('blocks an empty name before checkout', () => {
    const state = freshState();
    const pkg = state.packages.find((item) => item.id === 'mini');
    if (!pkg) throw new Error('missing Mini Play');
    expect(advanceWizard({
      step: 'details',
      date: futureDate(),
      draft: {
        location: ['87'],
      house: ['8'], zone: ['54'], termsAccepted:['yes'], policyVersion:['minisplash-customer-policy-v2'],
        tel: ['+974 5555 1234'],
        area: ['West Bay'],
        pin: ['25.285447,51.531040'],
      },
      pkg,
      state,
    })).toEqual({ ok: false, message: 'Enter your full name.' });
  });

  it('renders the date step heading for Mini Play', () => {
    const state = freshState();
    const pkg = state.packages.find((item) => item.id === 'mini');
    if (!pkg) throw new Error('missing Mini Play');
    const html = renderToStaticMarkup(<BookingWizard pkg={pkg} state={state} />);
    expect(html).toContain('Choose a date');
    expect(html).toContain('Date');
    expect(html).not.toContain('Staff preview');
    expect(html).not.toContain('+974');
  });

  it('renders Arabic wizard chrome and keeps the English validation key', () => {
    const state = freshState();
    const pkg = state.packages.find((item) => item.id === 'mini');
    if (!pkg) throw new Error('missing Mini Play');
    const html = renderToStaticMarkup(<BookingWizard pkg={pkg} state={state} locale="ar" />);
    expect(html).toContain('اختر التاريخ');
    expect(html).toContain('المجموع التقديري');
    expect(html).toContain('الأحد');
    expect(html).not.toContain('Choose a date');
    expect(html).not.toContain('>Sun<');
    const details = renderToStaticMarkup(
      <DetailsStep
        locale="ar"
        draft={{}}
        settings={state.custom}
        errors={{ name: 'Enter your full name.' }}
        onDraft={() => undefined}
      />,
    );
    expect(details).toContain('الاسم الكامل');
    expect(details).toContain('أدخل اسمك الكامل.');
    expect(details).toContain('Building No.');
    expect(details).toContain('رقم المبنى');
    expect(details).not.toContain('Full name');
    expect(details).not.toContain('Enter your full name.');
    expect(details).toContain('Outside Doha');
    const entry = renderToStaticMarkup(<DateEntry state={state} locale="ar" />);
    expect(entry).toContain('شاهد الباقات المتاحة');
    expect(entry).not.toContain('See available packages');
  });

  it('formats party dates in en-GB and Arabic with western digits', () => {
    expect(formatPartyDate('2026-11-17')).toBe('Tue, 17 Nov 2026');
    expect(formatPartyDate('2026-11-17', 'ar')).toContain('17');
    expect(formatPartyDate('2026-11-17', 'ar')).toContain('نوفمبر');
    expect(formatPartyDate('2026-11-17', 'ar')).not.toMatch(/[٠-٩]/);
  });

  it('builds an MS booking id from 5 bytes', () => {
    expect(newBookingId(Uint8Array.from([0xab, 0xcd, 0xef, 0x01, 0x23]))).toBe('MS-ABCDEF0123');
  });
});
