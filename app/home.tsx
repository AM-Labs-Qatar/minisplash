import type { LandingModel } from '../lib/landing';
import { HeroStage } from './hero-stage';
import { Icon } from './icons';

const STEPS = [
  ['01', 'Choose a date'],
  ['02', 'Pick a package and extras'],
  ['03', 'Book your party'],
] as const;

export function HomeView({ model }: { model: LandingModel }) {
  return (
    <div className="shell club customer-shell">
      <a className="skip" href="#main-content">Skip to content</a>
      <header className="top">
        <div className="wrap top-inner">
          <a className="brand" href="/" aria-label="Mini Splash home">
            <img src="/assets/brand-logo.png" alt="" width={350} height={322} />
          </a>
          <nav className="navigation" aria-label="Main menu">
            <a href="#packages">Packages</a>
            <a href="#how">How it works</a>
            <a className="button small dark" href="#packages">Plan a party <Icon name="arrow" /></a>
          </nav>
        </div>
      </header>
      <main id="main-content" tabIndex={-1}>
        <section className="hero wrap" aria-labelledby="hero-heading">
          <div className="hero-layout">
            <div className="hero-copy">
              <span className="party-kicker"><i /> KIDS’ PARTIES IN QATAR</span>
              <h1 id="hero-heading"><strong>Make a <em>splash.</em></strong></h1>
              <p>Inflatables, sprinklers and games. We bring the setup to you.</p>
              <div className="hero-actions">
                <a href="#packages" className="button dark">Check availability <Icon name="arrow" /></a>
                <a href="#packages" className="party-link">View packages <Icon name="down" /></a>
              </div>
            </div>
            <HeroStage />
          </div>
        </section>
        <div className="party-ribbon">
          <div className="wrap">
            <span><Icon name="people" /> Ages vary by package</span>
            <span><Icon name="check" /> Setup included</span>
            <span><Icon name="clock" /> 3 pm to midnight</span>
            <span><Icon name="shield" /> Female supervisor</span>
          </div>
        </div>
        {model.closedDays.length > 0 ? (
          <section className="section wrap" id="closed" aria-labelledby="closed-heading">
            <h2 id="closed-heading" className="eyebrow">Closed dates</h2>
            <ul className="closed-list">
              {model.closedDays.map((date) => (
                <li className="notice warn" key={date}><time dateTime={date}>{`${date} is unavailable`}</time></li>
              ))}
            </ul>
          </section>
        ) : null}
        <section className="section wrap" id="packages">
          <div className="section-head"><h2>Party packages</h2></div>
          <div className="cards">
            {model.packages.length === 0 ? <p className="muted">Packages are temporarily unavailable.</p> : model.packages.map((pkg) => (
              <article className={`card party-card party-${pkg.art}`} key={pkg.id}>
                <div className="card-picture">
                  <img src={pkg.image} alt="" />
                  <span className="package-label">{pkg.label}</span>
                </div>
                <div className="card-content">
                  <h3>{pkg.name}</h3>
                  <p>{pkg.description}</p>
                  <span className="feature"><Icon name="sparkle" /> {pkg.highlight}</span>
                  <div className="card-price">{pkg.price}<small>+ {pkg.insurance} insurance</small></div>
                  <a href={pkg.href} className="button">{pkg.action} <Icon name="arrow" /></a>
                </div>
              </article>
            ))}
          </div>
        </section>
        <section className="section wrap" id="how" aria-labelledby="how-heading">
          <div className="section-head"><h2 id="how-heading">How it works</h2></div>
          <div className="how">
            {STEPS.map(([number, label]) => (
              <div key={number}><span className="eyebrow">{number}</span><b>{label}</b></div>
            ))}
          </div>
        </section>
      </main>
      <footer className="foot">
        <div className="wrap">
          <a className="brand" href="/" aria-label="Mini Splash home">
            <img src="/assets/brand-logo.png" alt="" width={350} height={322} />
          </a>
          <p>Big fun for little people · Qatar</p>
        </div>
      </footer>
    </div>
  );
}
