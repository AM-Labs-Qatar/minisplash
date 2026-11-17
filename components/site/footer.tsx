import { miniSplashContacts } from '../../lib/domain/brand-contact';
import type { AppLocale } from '../../lib/i18n/config';
import { messages } from '../../lib/i18n/messages';
import { withLocale } from '../../lib/i18n/path';
import { Icon } from '../ui/icons';

export function Footer({ locale = 'en' }: { locale?: AppLocale }) {
  const copy = messages(locale);
  return <footer className="foot site-footer"><div className="wrap footer-grid">
    <div className="footer-brand"><a className="brand" href={withLocale('/', locale)} aria-label={copy.a11y.homeAria}><img src="/assets/brand-logo.png" alt="Mini Splash" width={350} height={322}/></a><p>{copy.footer.tagline}</p></div>
    <nav className="footer-section footer-policies" aria-label={copy.footer.policiesAria}><a href={withLocale('/policy', locale)} target="_blank" rel="noopener noreferrer">{copy.footer.policyLink}</a></nav>
    <nav className="footer-section footer-contact" aria-label={copy.footer.contactHeading}><h2>{copy.footer.contactHeading}</h2>{miniSplashContacts.map(({ icon, label, href }) => (
      <a key={icon} className="footer-contact-link" href={href} dir="ltr" lang="en" target={icon === 'phone' ? undefined : '_blank'} rel={icon === 'phone' ? undefined : 'noopener noreferrer'}><Icon name={icon} /><span className="footer-contact-label">{label}</span></a>
    ))}</nav>
  </div></footer>;
}
