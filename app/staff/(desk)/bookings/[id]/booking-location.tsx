import { Icon } from '../../../../../components/ui/icons';
import type { ClubBooking } from '../../../../../lib/infrastructure/store/types';

export function BookingLocation({ booking }: { booking: Pick<ClubBooking, 'delivery' | 'location' | 'pin'> }) {
  const area = booking.delivery?.area;
  const address = booking.location;
  const pin = booking.pin;
  return <div className="booking-location-fact">
    <dt>Delivery location</dt>
    <dd className="booking-delivery">
      {area && <span>{area}</span>}
      {address && address !== area && <span>{address}</span>}
      {!area && !address && !pin && <span>Not provided</span>}
      {pin && <a
        className="button small light booking-map-button"
        href={`https://www.google.com/maps/search/?api=1&query=${pin.lat},${pin.lng}`}
        target="_blank"
        rel="noreferrer"
      ><Icon name="pin" /> Open in Maps</a>}
    </dd>
  </div>;
}
