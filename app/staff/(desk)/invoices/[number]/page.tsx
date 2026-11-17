import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Icon } from '../../../../../components/ui/icons';
import { today } from '../../../../../lib/domain/booking';
import { miniSplashContacts } from '../../../../../lib/domain/brand-contact';
import { requireOperationsStaff } from '../../../../../lib/operations/access';
import { invoicePresentation } from '../../../../../lib/operations/invoice-presentation';
import { invoiceBalance, money } from '../../../../../lib/operations/model';
import { staffDate } from '../../../../../lib/staff/desk';
import { InvoicePdfActions } from './pdf-actions';

export const metadata = { title: 'Invoice preview · Mini Splash' };

export default async function InvoicePreview({ params, searchParams }: {
  params: Promise<{ number: string }>;
  searchParams: Promise<{ from?: string; view?: string }>;
}) {
  const [{ number }, { from, view }, { store }] = await Promise.all([params, searchParams, requireOperationsStaff()]);
  const { state } = await store.load();
  const invoice = state.operations?.invoices.find(row => row.number === number);
  if (!invoice) notFound();
  const booking = state.bookings.find(row => row.id === invoice.bookingId);
  const backToBooking = from === 'booking' && Boolean(booking);
  const backHref = backToBooking
    ? `/staff/bookings/${encodeURIComponent(invoice.bookingId)}#booking-payment`
    : '/staff/invoices' + (view === 'unpaid' || view === 'overdue' ? `?view=${view}` : '');
  const billing = invoiceBalance(invoice, today());
  const { packageCharge, items, charges } = invoicePresentation(invoice, booking?.inventorySources, booking?.delivery?.zone);
  const event = [staffDate(invoice.date), invoice.time].filter(Boolean).join(' · ');

  return (
    <section className="invoice-preview">
      <div className="invoice-preview-toolbar">
        <Link className="button small light invoice-back" href={backHref}>
          <Icon name="back" /> {backToBooking ? 'Back to booking' : 'Back to invoices'}
        </Link>
        <InvoicePdfActions key={invoice.number} number={invoice.number} />
      </div>
      <article className="panel invoice-preview-paper">
        <div className="invoice-preview-head">
          <div>
            <img src="/assets/brand-logo.png" width={96} height={98} alt="Mini Splash" />
            <div className="invoice-contacts" aria-label="Mini Splash contact details">
              {miniSplashContacts.map(({ icon, label, href }) => (
                <a key={icon} href={href} target={icon === 'phone' ? undefined : '_blank'} rel={icon === 'phone' ? undefined : 'noopener noreferrer'}>
                  <Icon name={icon} /> {label}
                </a>
              ))}
            </div>
          </div>
          <div>
            <h1>Invoice {invoice.number}</h1>
            <p className="muted">{invoice.bookingId} · {billing.status}</p>
          </div>
        </div>
        <dl className="invoice-preview-details">
          <div><dt>Customer</dt><dd>{invoice.customer.name || '—'}</dd></div>
          <div><dt>Invoice date</dt><dd>{staffDate(invoice.issued)}</dd></div>
          <div><dt>Contact</dt><dd>{[invoice.customer.tel, invoice.customer.email].filter(Boolean).join(' · ') || '—'}</dd></div>
          <div><dt>Event</dt><dd>{event}</dd></div>
          <div><dt>Location</dt><dd>{invoice.customer.address || '—'}</dd></div>
          <div><dt>Due date</dt><dd>{staffDate(invoice.due)}</dd></div>
        </dl>
        <dl className="invoice-preview-charges">
          <div className="invoice-preview-package">
            <dt>{packageCharge.name}</dt>
            <dd>{money(Math.round(packageCharge.amount * 100))}</dd>
            {items.length > 0 && <dd className="invoice-preview-items">{items.join(' · ')}</dd>}
          </div>
          {charges.map(({ name, amount }, index) => (
            <div key={`${name}-${index}`}>
              <dt>{name}</dt><dd>{amount === null ? 'Included' : money(Math.round(amount * 100))}</dd>
            </div>
          ))}
          <div className="invoice-preview-total"><dt>Total</dt><dd>{money(invoice.total)}</dd></div>
          {billing.paid > 0 && <div><dt>Payments after refunds</dt><dd>{money(billing.paid)}</dd></div>}
          {billing.credited > 0 && <div><dt>Credits</dt><dd>{money(billing.credited)}</dd></div>}
          {billing.refundDue > 0 && <div><dt>Refund due</dt><dd>{money(billing.refundDue)}</dd></div>}
          <div><dt>Balance due</dt><dd>{money(billing.balance)}</dd></div>
        </dl>
      </article>
    </section>
  );
}
