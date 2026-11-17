import type { AppLocale } from '../../lib/i18n/config';
import { CUSTOMER_POLICY } from '../../lib/domain/customer-policy';

export function PolicyContent({ locale }: { locale: AppLocale }) {
  return (
    <div className="policy-sections">
      {CUSTOMER_POLICY.map(([title, arabicTitle, text, translation]) => (
        <section key={title}>
          <h3>{locale === 'ar' ? arabicTitle : title}</h3>
          <p>{locale === 'ar' ? translation : text}</p>
        </section>
      ))}
    </div>
  );
}
