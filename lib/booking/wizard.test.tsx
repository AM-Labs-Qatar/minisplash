import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { BookingWizard } from '../../app/book/[packageId]/wizard';
import { freshState, today } from '../domain';
import { advanceWizard, newBookingId } from './wizard';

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
      house: ['8'], zone: ['54'], termsAccepted:['yes'], policyVersion:['minisplash-customer-policy-v1'],
        tel: ['+974 5555 1234'],
        area: ['West Bay'],
        pin: ['25.285447,51.531040'],
      },
      pkg,
      state,
    })).toEqual({ ok: false, message: 'Enter a name and a party location.' });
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

  it('builds an MS booking id from 5 bytes', () => {
    expect(newBookingId(Uint8Array.from([0xab, 0xcd, 0xef, 0x01, 0x23]))).toBe('MS-ABCDEF0123');
  });
});
