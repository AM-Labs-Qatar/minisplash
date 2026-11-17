import { formatQatarTime, qatarDateOf } from '../../../../lib/domain/qatar-time';
import { invoiceBalance, money, type Operations } from '../../../../lib/operations/model';
import { staffDate, staffMoney } from '../../../../lib/staff/desk';
import type { ClubBooking } from '../../../../lib/infrastructure/store/types';

export type BookingRow = {
  id: string;
  date: string;
  amount: number;
  paymentStatus: string;
  balance: string;
  fulfillment: string;
  upcoming: boolean;
  /** Party / event day the customer requested. */
  dateLabel: string;
  timeLabel: string;
  /** When the booking request was submitted (Qatar). Empty when unknown. */
  submittedLabel: string;
  submittedAt: string;
  packageLabel: string;
  packageName: string;
  status: string;
  name: string;
  tel: string;
  email: string;
  quote: string;
};


const defaults = { payment: 'all', view: 'all', status: 'all', q: '', sort: 'date-asc', package: 'all', from: '', to: '' };
export type BookingFilters = typeof defaults;

export function bookingFilters(params: Partial<BookingFilters>): BookingFilters {
  return Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => [
    key, typeof params[key as keyof BookingFilters] === 'string' ? params[key as keyof BookingFilters] : fallback,
  ])) as BookingFilters;
}

export function bookingQuery(filters: BookingFilters): string {
  const params = new URLSearchParams(Object.entries(filters).filter(([key, value]) => value !== defaults[key as keyof BookingFilters]));
  return params.size ? '?' + params.toString() : '';
}

export function visibleBookings(rows: BookingRow[], { payment, view, status, q, sort, package: packageName, from, to }: BookingFilters) {
  const search = q.trim().toLowerCase();
  return rows.filter(row =>
    (payment === 'all' || row.paymentStatus === payment) &&
    (view === 'all' || (view === 'deliveries' && row.upcoming) || (view === 'returns' && ['delivered', 'collected'].includes(row.fulfillment))) &&
    (status === 'all' || row.status === status) &&
    (packageName === 'all' || row.packageName === packageName) &&
    (!from || row.date >= from) && (!to || row.date <= to) &&
    [row.id, row.name, row.tel, row.email, row.packageName].join(' ').toLowerCase().includes(search)
  ).sort((a, b) => {
    const order = sort === 'date-desc' ? b.date.localeCompare(a.date) :
      sort === 'name' ? a.name.localeCompare(b.name) :
      sort === 'amount-desc' ? b.amount - a.amount : a.date.localeCompare(b.date);
    return order || a.id.localeCompare(b.id);
  });
}

export function bookingRow(packages: { id: string; no?: string }[], booking: ClubBooking, ops: Operations, now: string): BookingRow {
  const pkg = packages.find((item) => item.id === booking.packageId);
  const invoice = ops.invoices.filter(row => row.bookingId === booking.id).at(-1);
  const billing = invoice && invoiceBalance(invoice, now);
  const fulfillment = ops.reservations.find(row => row.bookingId === booking.id && row.phase !== 'released')?.phase ?? 'Unscheduled';
  return {
    paymentStatus: billing?.status ?? (booking.stockTracked ? 'Full payment simulated' : 'Uninvoiced'),
    balance: billing && billing.balance > 0 ? money(billing.balance) : '',
    fulfillment,
    upcoming: booking.status === 'Confirmed' && !['delivered', 'collected', 'returned'].includes(fulfillment) && (booking.schedule?.delivery ? qatarDateOf(booking.schedule.delivery) : booking.date) >= now,
    id: booking.id,
    date: booking.date,
    amount: booking.quote ?? 0,
    dateLabel: staffDate(booking.date),
    timeLabel: booking.eventTime ? formatQatarTime(booking.eventTime) : '',
    submittedAt: booking.createdAt ?? '',
    submittedLabel: staffSubmitted(booking.createdAt),
    packageLabel: pkg?.id === 'custom' || !pkg?.no ? 'Custom' : `No. ${Number(pkg.no)}`,
    packageName: booking.packageName ?? pkg?.id ?? '',
    status: booking.status,
    name: booking.name ?? '',
    tel: booking.tel ?? '',
    email: booking.email ?? '',
    quote: staffMoney(typeof booking.quote === 'number' ? booking.quote : 0),
  };
}

/** Calendar day the request arrived, Qatar local. */
export function staffSubmitted(createdAt?: string): string {
  if (!createdAt) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Qatar',
  }).format(new Date(createdAt));
}
