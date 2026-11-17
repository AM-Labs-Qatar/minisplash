import { miniSplashContacts } from '../../lib/domain/brand-contact';
import { Icon } from '../ui/icons';

export function Footer() {
  return <footer className="foot site-footer"><div className="wrap footer-grid">
    <div className="footer-brand"><a className="brand" href="/" aria-label="Mini Splash home"><img src="/assets/brand-logo.png" alt="Mini Splash" width={350} height={322}/></a><p>Big fun for little people, Qatar</p></div>
    <nav className="footer-section" aria-label="Policies"><a href="/policy" target="_blank" rel="noopener noreferrer">Privacy &amp; customer policy</a></nav>
    <nav className="footer-section" aria-label="Contact us"><h2>Contact us</h2>{miniSplashContacts.map(({ icon, label, href }) => (
      <a key={icon} href={href} target={icon === 'phone' ? undefined : '_blank'} rel={icon === 'phone' ? undefined : 'noopener noreferrer'}><Icon name={icon} /> {label}</a>
    ))}</nav>
  </div></footer>;
}
