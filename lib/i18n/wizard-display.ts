import type { AppLocale } from './config';
import { catalogLabel } from './catalog';
import { messages, t } from './messages';

type ErrorCopy = ReturnType<typeof messages>['wizard']['errors'];

const AVAILABILITY = {
  'Past date': 'past',
  Closed: 'closed',
  Available: 'available',
  Unavailable: 'unavailable',
} as const;

const PAYMENT = {
  'Awaiting payment': 'awaiting',
  Pending: 'pending',
  Unpaid: 'unpaid',
  Simulated: 'simulated',
  'Card online': 'card',
  Settled: 'settled',
  Void: 'voided',
  'Refund due': 'refundDue',
  Overdue: 'overdue',
  'Part paid': 'partPaid',
} as const;

/** Translate a stored English wizard or validation message at render. Unknown text stays as-is. */
export function displayWizardMessage(locale: AppLocale, message: string): string {
  const direct = translateOne(locale, message);
  if (direct !== null) return direct;
  if (!message.includes('. ')) return message;
  const parts = message.split('. ');
  let changed = false;
  const next = parts.map((part, index) => {
    const sentence = index < parts.length - 1 ? `${part}.` : part;
    const hit = translateOne(locale, sentence);
    if (hit === null) return sentence;
    changed = true;
    return hit;
  });
  return changed ? next.join(' ') : message;
}

export function displayAvailability(locale: AppLocale, status: string): string {
  const key = AVAILABILITY[status as keyof typeof AVAILABILITY];
  return key ? messages(locale).wizard.availability[key] : status;
}

export function displayPayment(locale: AppLocale, status: string): string {
  const key = PAYMENT[status as keyof typeof PAYMENT];
  return key ? messages(locale).done.payment[key] : status;
}

const QUOTE_EXACT = {
  'Refundable insurance': 'insurance',
  'Package discount': 'discount',
  'Service and staff': 'service',
  'Games bundle': 'games',
  'Add-ons': 'addons',
  Booking: 'booking',
} as const;

/** Display a stored English quote line. Unknown names fall through catalogLabel. */
export function displayQuoteLine(locale: AppLocale, name: string): string {
  const exact = QUOTE_EXACT[name as keyof typeof QUOTE_EXACT];
  if (exact) return messages(locale).quote[exact];
  const delivery = /^Delivery to (.+)$/.exec(name);
  if (delivery?.[1]) return t(messages(locale).quote.deliveryTo, { area: catalogLabel(locale, delivery[1]) });
  const chairs = /^(\d+) extra chairs?$/.exec(name);
  if (chairs?.[1]) return extraChairsLabel(locale, Number(chairs[1]));
  return catalogLabel(locale, name);
}

function extraChairsLabel(locale: AppLocale, count: number): string {
  if (locale !== 'ar') return `${count} extra ${count === 1 ? 'chair' : 'chairs'}`;
  if (count === 1) return 'كرسي إضافي';
  if (count === 2) return 'كرسيان إضافيان';
  if (count >= 3 && count <= 10) return `${count} كراسي إضافية`;
  return `${count} كرسي إضافي`;
}

export function formatHours(locale: AppLocale, hours: number, from = false): string {
  if (locale !== 'ar') return from ? `from ${hours} hours` : `${hours} hours`;
  const body = from ? arabicHoursFrom(hours) : arabicHoursCount(hours);
  return from ? `من ${body}` : body;
}

export function packageKindLabel(locale: AppLocale, pkg: { id: string; no?: string }): string {
  const landing = messages(locale).landing;
  if (pkg.id === 'custom' || !pkg.no) return landing.customPackage;
  return t(landing.packageN, { n: Number(pkg.no) });
}

function translateOne(locale: AppLocale, message: string): string | null {
  const english = messages('en').wizard.errors;
  const local = messages(locale).wizard.errors;
  for (const [key, value] of Object.entries(english) as [keyof ErrorCopy, string][]) {
    if (value.includes('{')) continue;
    if (value === message) return local[key];
  }
  const choose = /^Choose (exactly|at least|up to) (\d+) for (.+)\.$/.exec(message);
  if (choose) {
    const kind = choose[1];
    const key = kind === 'exactly' ? 'chooseExactly' : kind === 'at least' ? 'chooseAtLeast' : 'chooseUpTo';
    return t(local[key], { count: choose[2] ?? '', name: choose[3] ?? '' });
  }
  const reviewOptions = /^Review the available options for (.+)\.$/.exec(message);
  if (reviewOptions) return t(local.reviewOptions, { name: reviewOptions[1] ?? '' });
  const reviewQuantity = /^Review the quantity for (.+)\.$/.exec(message);
  if (reviewQuantity) return t(local.reviewQuantity, { name: reviewQuantity[1] ?? '' });
  const addonGone = /^(.+) is no longer available as an add-on\.$/.exec(message);
  if (addonGone) return t(local.addonGone, { name: addonGone[1] ?? '' });
  return null;
}

function arabicHoursCount(hours: number): string {
  if (hours === 1) return 'ساعة';
  if (hours === 2) return 'ساعتان';
  if (hours >= 3 && hours <= 10) return `${hours} ساعات`;
  return `${hours} ساعة`;
}

function arabicHoursFrom(hours: number): string {
  if (hours === 1) return 'ساعة';
  if (hours === 2) return 'ساعتين';
  if (hours >= 3 && hours <= 10) return `${hours} ساعات`;
  return `${hours} ساعة`;
}
