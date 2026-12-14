import type { BookingReceipt } from '../../../lib/infrastructure/store/types';
import { formatPartyDate, formatQar } from '../../../lib/booking/wizard';
import { Icon } from '../../../components/ui/icons';
import type { AppLocale } from '../../../lib/i18n/config';
import { messages } from '../../../lib/i18n/messages';
import { withLocale } from '../../../lib/i18n/path';
import { catalogLabel } from '../../../lib/i18n/catalog';
import { displayPayment } from '../../../lib/i18n/wizard-display';
import { ConfirmationInvoice } from './confirmation-invoice';

export function DoneView({ receipt, invoice, locale = 'en', notice }: {
  receipt: BookingReceipt | null;
  invoice?: { number: string; token?: string };
  locale?: AppLocale;
  notice?: 'failed';
}) {
  const home = withLocale('/', locale);
  const copy = messages(locale);
  const done = copy.done;
  if (!receipt) {
    return (
      <main id="main-content" tabIndex={-1} className="booking wrap">
        <div className="panel success">
          <h1>{done.unavailableTitle}</h1>
          <p>{done.unavailableBody}</p>
          <a className="button dark" href={home}>{copy.policy.back}</a>
        </div>
      </main>
    );
  }
  const awaiting = receipt.payment === 'Awaiting payment' || receipt.payment === 'Pending' || receipt.payment === 'Unpaid';
  const failed = notice === 'failed' && awaiting;
  return (
    <main id="main-content" tabIndex={-1} className="booking wrap">
      <div className="panel success">
        <span className="badge">
          <Icon name="check" /> {failed ? done.paymentFailed : receipt.payment === 'Simulated' ? done.demoPaid : awaiting ? done.bookingReceived : done.paymentReceived}
        </span>
        <h1>{failed ? done.paymentFailed : awaiting ? done.bookingReceived : receipt.confirmed && receipt.payment === 'Simulated' ? done.demoConfirmed : done.bookingConfirmed}</h1>
        <p>
          <strong>{catalogLabel(locale, receipt.packageName)}</strong>, <time dateTime={receipt.date}>{formatPartyDate(receipt.date, locale)}</time>
        </p>
        <p>
          {done.reference} <strong>{receipt.id}</strong>, {formatQar(receipt.quote)}
        </p>
        <p>{done.paymentLabel}: {displayPayment(locale, receipt.payment)}</p>
        <p className="muted">{done.confirmedBody} {done.receivedTail}</p>
        {invoice && <ConfirmationInvoice bookingId={receipt.id} number={invoice.number} token={invoice.token} locale={locale} />}
        <a className="button dark" href={home}>
          {copy.policy.back} <Icon name="arrow" />
        </a>
      </div>
    </main>
  );
}
