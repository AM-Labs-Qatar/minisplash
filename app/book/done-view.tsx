import type { BookingReceipt } from '../../lib/infrastructure/store/types';
import { formatPartyDate, formatQar, NO_MONEY_COPY } from '../../lib/booking/wizard';
import { Icon } from '../../components/ui/icons';

export function DoneView({ receipt }: { receipt: BookingReceipt | null }) {
  if (!receipt) {
    return (
      <main id="main-content" tabIndex={-1} className="booking wrap">
        <div className="panel success">
          <h1>Booking unavailable</h1>
          <p>This confirmation is only available for a booking placed in this demo.</p>
          <a className="button dark" href="/">Back to Mini Splash</a>
        </div>
      </main>
    );
  }
  return (
    <main id="main-content" tabIndex={-1} className="booking wrap">
      <div className="panel success">
        <span className="badge"><Icon name="check" /> Demo payment successful</span>
        <h1>{receipt.confirmed ? 'Demo booking confirmed' : 'Booking received'}</h1>
        <p><strong>{receipt.packageName}</strong>, <time dateTime={receipt.date}>{formatPartyDate(receipt.date)}</time></p>
        <p>Booking reference <strong>{receipt.id}</strong>, {formatQar(receipt.quote)}</p>
        <p>Payment: {receipt.payment}</p>
        <p className="muted">{NO_MONEY_COPY} Mini Splash has received your booking.</p>
        <a className="button dark" href="/">Back to Mini Splash <Icon name="arrow" /></a>
      </div>
    </main>
  );
}
