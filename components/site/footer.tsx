import { Icon } from '../ui/icons';

export function Footer() {
  return <footer className="foot site-footer"><div className="wrap footer-grid">
    <div className="footer-brand"><a className="brand" href="/" aria-label="Mini Splash home"><img src="/assets/brand-logo.png" alt="Mini Splash" width={350} height={322}/></a><p>Big fun for little people, Qatar</p></div>
    <nav className="footer-section" aria-label="Policies"><a href="/policy" target="_blank" rel="noopener noreferrer">Privacy &amp; customer policy</a></nav>
    <nav className="footer-section" aria-label="Contact us"><h2>Contact us</h2><a href="tel:+97470070313">+974 7007 0313</a><a href="https://wa.me/97470070313" target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" /> WhatsApp</a><a href="https://www.instagram.com/minisplash.qa/" target="_blank" rel="noopener noreferrer"><Icon name="instagram" /> minisplash.qa</a></nav>
  </div></footer>;
}
