import type { BookingReceipt } from '../../lib/infrastructure/store/types';
import { formatPartyDate, formatQar, NO_MONEY_COPY } from '../../lib/booking/wizard';
import { Icon } from '../../components/ui/icons';
import { ConfirmationInvoice } from './confirmation-invoice';

export function DoneView({ receipt, invoice }: {
  receipt: BookingReceipt | null;
  invoice?: { number: string; token?: string };
}) {
  if (!receipt) {
    return (
      <main id="main-content" tabIndex={-1} className="booking wrap">
        <div className="panel success">
          <h1>Booking unavailable</h1>
          <p>This confirmation link is invalid or expired.</p>
          <a className="button dark" href="/">Back to Mini Splash</a>
        </div>
      </main>
    );
  }
  const awaiting = receipt.payment === 'Awaiting payment' || receipt.payment === 'Pending' || receipt.payment === 'Unpaid';
  return (
    <main id="main-content" tabIndex={-1} className="booking wrap">
      <div className="panel success">
        <span className="badge">
          <Icon name="check" /> {receipt.payment === 'Simulated' ? 'Demo payment successful' : awaiting ? 'Booking received' : 'Payment received'}
        </span>
        <h1>{awaiting ? 'Booking received' : receipt.confirmed && receipt.payment === 'Simulated' ? 'Demo booking confirmed' : 'Booking confirmed'}</h1>
        <p>
          <strong>{receipt.packageName}</strong>, <time dateTime={receipt.date}>{formatPartyDate(receipt.date)}</time>
        </p>
        <p>
          Booking reference <strong>{receipt.id}</strong>, {formatQar(receipt.quote)}
        </p>
        <p>Payment: {receipt.payment}</p>
        <p className="muted">{NO_MONEY_COPY} Mini Splash has received your booking.</p>
        {invoice && <ConfirmationInvoice bookingId={receipt.id} number={invoice.number} token={invoice.token} />}
        <a className="button dark" href="/">
          Back to Mini Splash <Icon name="arrow" />
        </a>
      </div>
    </main>
  );
}
