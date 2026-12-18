import { Suspense } from 'react';
import { Icon } from '../ui/icons';
import type { AppLocale } from '../../lib/i18n/config';
import { messages } from '../../lib/i18n/messages';
import { withLocale } from '../../lib/i18n/path';
import { LocaleSwitcher } from './locale-switcher';

export function SiteHeader({ locale, pathname }: { locale: AppLocale; pathname: string }) {
  const copy = messages(locale);
  const home = withLocale('/', locale);
  const onHome = pathname === '/';
  const packagesHref = onHome ? '#packages' : `${home}#packages`;
  const howHref = onHome ? '#how' : `${home}#how`;
  return (
    <>
      <a className="skip" href="#main-content">{copy.a11y.skip}</a>
      <header className="top">
        <div className="wrap top-inner">
          <a className="brand" href={home} aria-label={copy.a11y.homeAria}>
            <img src="/assets/brand-logo.png" alt="" width={350} height={322} />
          </a>
          <nav className="navigation" aria-label={copy.a11y.mainMenu}>
            <a href={packagesHref}>{copy.nav.packages}</a>
            <a href={howHref}>{copy.nav.how}</a>
            <Suspense fallback={<span className="locale-switcher" aria-hidden="true" />}>
              <LocaleSwitcher locale={locale} pathname={pathname} />
            </Suspense>
            {onHome && <a className="button small dark" href={withLocale('/book', locale)}>{copy.nav.planParty} <Icon name="arrow" /></a>}
          </nav>
        </div>
      </header>
    </>
  );
}
