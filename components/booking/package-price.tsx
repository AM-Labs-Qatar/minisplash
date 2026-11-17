import { formatQar } from '../../lib/booking/wizard';
import { packageOffer, type PartyPackage } from '../../lib/domain/catalog';
import type { AppLocale } from '../../lib/i18n/config';
import { messages, t } from '../../lib/i18n/messages';

export function PackagePrice({ packageInfo, locale = 'en' }: { packageInfo: PartyPackage; locale?: AppLocale }) {
  const copy = messages(locale);
  if (packageInfo.price === null) return <span>{copy.wizard.buildYourOwn}</span>;
  const offer = packageOffer(packageInfo);
  const insurance = packageInfo.insurance > 0
    ? <small className="package-insurance">{t(copy.wizard.insurancePlus, { amount: formatQar(packageInfo.insurance) })}</small>
    : null;
  if (offer === undefined) {
    return <span className="package-price">{formatQar(packageInfo.price)}{insurance}</span>;
  }
  const regular = formatQar(packageInfo.price);
  const offerAmount = formatQar(offer);
  return <span className="package-offer package-price">
    <del className="regular-price" aria-label={t(copy.home.regularPriceAria, { price: regular })}>{regular}</del>
    <strong aria-label={t(copy.wizard.offerPrice, { price: offerAmount })}>{offerAmount}</strong>
    {insurance}
  </span>;
}
