import { formatQar } from '../../lib/booking/wizard';
import { packageOffer, type PartyPackage } from '../../lib/domain/catalog';

export function PackagePrice({ packageInfo }: { packageInfo: PartyPackage }) {
  if (packageInfo.price === null) return <span>Build your own</span>;
  const offer = packageOffer(packageInfo);
  if (offer === undefined) return <span>{formatQar(packageInfo.price)}</span>;
  const regular = formatQar(packageInfo.price);
  return <span className="package-offer">
    <del className="regular-price" aria-label={`Regular price ${regular}`}>{regular}</del>
    <strong aria-label={`Offer price ${formatQar(offer)}`}>{formatQar(offer)}</strong>
  </span>;
}
