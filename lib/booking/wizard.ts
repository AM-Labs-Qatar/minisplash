import type { PartyPackage } from '../domain/catalog';
import {
  availability,
  bookingQuote,
  dataView,
  today,
  validDetails,
  type AppState,
} from '../domain/booking';
import type { PublicClubState } from '../infrastructure/store/types';

export const WIZARD_STEPS = ['date', 'items', 'addons', 'details', 'checkout'] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];
export type WizardDraft = Record<string, string[]>;

export const STEP_HEADING: Record<WizardStep, string> = {
  date: 'Choose a date',
  items: 'Choose your items',
  addons: 'Add-ons',
  details: 'Party details',
  checkout: 'Review booking',
};

export const STEP_LABEL = ['Date', 'Items', 'Add-ons', 'Details', 'Checkout'] as const;

export const STEP_ACTION: Record<WizardStep, string> = {
  date: 'Continue to items',
  items: 'Continue to add-ons',
  addons: 'Continue to details',
  details: 'Review booking',
  checkout: 'Pay now',
};

export const DEMO_GATEWAY_NOTE =
  'Card payment creates your invoice automatically. Without Stripe keys, test mode posts the same ledger entry the webhook would.';
export const NO_MONEY_COPY = 'Your booking and invoice are confirmed.';

export type AdvanceResult = { ok: true; step: WizardStep } | { ok: false; message: string };

export function quoteState(state: PublicClubState): AppState {
  return {
    packages: state.packages,
    custom: state.custom,
    blocks: state.blocks,
    daily: state.daily,
    stockBlocks: state.stockBlocks,
    itemImages: state.itemImages,
    bookings: state.bookings.map((booking) => ({
      id: 'public',
      date: booking.date,
      packageId: 'public',
      status: 'Requested',
      items: booking.items,
      stockTracked: booking.stockTracked,
    })),
    warehouse: state.warehouse,
  };
}

export function advanceWizard(input: {
  step: WizardStep;
  date: string | null;
  draft: WizardDraft;
  pkg: PartyPackage;
  state: AppState;
}): AdvanceResult {
  const { step, date, draft, pkg, state } = input;
  if (!date || availability(state, date) !== 'Available') {
    return { ok: false, message: 'Choose another available date.' };
  }
  if (step === 'date') return { ok: true, step: 'items' };
  const quoted = bookingQuote(pkg, state, step === 'items' ? optionDraft(draft) : draft, date);
  if (quoted.errors.length) return { ok: false, message: quoted.errors.join(' ') };
  if (step === 'items') return { ok: true, step: 'addons' };
  if (step === 'addons') return { ok: true, step: 'details' };
  const issue = validDetails(dataView(draft));
  if (issue) return { ok: false, message: issue };
  if (step === 'details') return { ok: true, step: 'checkout' };
  return { ok: true, step: 'checkout' };
}

export function formatQar(amount: number): string {
  return `${new Intl.NumberFormat('en-QA').format(amount)} QAR`;
}

export function formatPartyDate(value: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${value}T12:00:00Z`));
}

export function newBookingId(bytes: Uint8Array): string {
  if (bytes.length !== 5) throw new Error('Booking id needs 5 bytes.');
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `MS-${hex}`;
}

export function monthOf(iso: string = today()): { year: number; month: number } {
  const [year, month] = iso.split('-').map(Number) as [number, number];
  return { year, month: month - 1 };
}

function optionDraft(draft: WizardDraft): WizardDraft {
  return Object.fromEntries(Object.entries(draft).filter(([key]) => key.startsWith('opt-')));
}
