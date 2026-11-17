import {Footer} from './footer';
import {PackageReveals} from './package-reveals';
import {SmoothPackages} from './smooth-packages';
import type { LandingModel } from '../../lib/marketing/landing';
import { HeroStage } from './hero-stage';
import { Icon } from '../ui/icons';
import { SiteHeader } from './site-header';
import type { AppLocale } from '../../lib/i18n/config';
import { catalogLabel } from '../../lib/i18n/catalog';
import { messages, t } from '../../lib/i18n/messages';
import { withLocale } from '../../lib/i18n/path';

export function HomeView({ model, locale }: { model: LandingModel; locale: AppLocale }) {
  const home = messages(locale).home;
  const book = withLocale('/book', locale);
  const steps = [
    ['01', home.stepChooseDate],
    ['02', home.stepPickPackage],
    ['03', home.stepBookParty],
  ] as const;
  return (
    <div className="shell club customer-shell">
      <SiteHeader locale={locale} pathname="/" />
      <PackageReveals/><SmoothPackages/><main id="main-content" tabIndex={-1}>
        <section className="hero wrap" aria-labelledby="hero-heading">
          <div className="hero-layout">
            <div className="hero-copy">
              <span className="party-kicker">{home.kicker}</span>
              <h1 id="hero-heading"><strong>{home.headlineLead}<em>{home.headlineEm}</em></strong></h1>
              <p>{home.sub}</p>
              <div className="hero-actions">
                <a href={book} className="button dark">{home.checkAvailability} <Icon name="arrow" /></a>
                <a href="#packages" className="party-link">{home.viewPackages} <Icon name="down" /></a>
              </div>
            </div>
            <HeroStage locale={locale} />
          </div>
        </section>
        <div className="party-ribbon">
          <div className="wrap">
            <span><Icon name="people" /> {home.ribbonAges}</span>
            <span><Icon name="check" /> {home.ribbonSetup}</span>
            <span><Icon name="clock" /> {home.ribbonHours}</span>
            <span><Icon name="shield" /> {home.ribbonSupervisor}</span>
          </div>
        </div>
        <section className="how wrap booking-guide" id="how" aria-labelledby="how-heading">
          <h2 id="how-heading">{home.howHeading}</h2>
          <ol>
            {steps.map(([number, label]) => (
              <li key={number}><span className="guide-number">{number}</span><b>{label}</b></li>
            ))}
          </ol>
        </section>
        <section className="section wrap" id="packages">
          <div className="section-head"><h2>{home.packagesHeading}</h2></div>
          <div className="cards">
            {model.packages.length === 0 ? <p className="muted">{home.packagesUnavailable}</p> : model.packages.map((pkg) => (
              <article className={`card party-card party-${pkg.art}`} key={pkg.id}>
                <div className="card-picture">
                  <img src={pkg.image} alt="" />
                  <span className="package-label">{pkg.label}</span>
                </div>
                <div className="card-content">
                  <h3>{catalogLabel(locale, pkg.name)}</h3>
                  <p>{catalogLabel(locale, pkg.description)}</p>
                  {pkg.highlight && <span className="feature"><Icon name="sparkle" /> {catalogLabel(locale, pkg.highlight)}</span>}
                  <div className="card-price">{pkg.regularPrice && <del className="regular-price" aria-label={t(home.regularPriceAria, { price: pkg.regularPrice })}>{pkg.regularPrice}</del>}{pkg.price}<small className="card-insurance">{t(home.insuranceNote, { amount: pkg.insurance })}</small></div>
                  <a href={pkg.href} className="button">{pkg.action} <Icon name="arrow" /></a>
                </div>
              </article>
            ))}
          </div>
        </section>

      </main>
      <Footer locale={locale} />
    </div>
  );
}
