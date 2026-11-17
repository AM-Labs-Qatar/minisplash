import { BookFrame } from '../book/shell';
import { PolicyContent } from '../../../components/site/policy-content';
import { messages } from '../../../lib/i18n/messages';
import { withLocale } from '../../../lib/i18n/path';
import { requireLocale } from '../locale';

export default async function PolicyPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = requireLocale((await params).locale);
  const policy = messages(locale).policy;
  return (
    <BookFrame locale={locale} pathname="/policy">
      <main className="wrap policy-page" id="main-content">
        <a href={withLocale('/', locale)}>{policy.back}</a>
        <h1>{policy.title}</h1>
        <section className="panel">
          <h2>{policy.privacyHeading}</h2>
          <p>{policy.privacyBody}</p>
        </section>
        <section className="panel">
          <h2>{policy.customerHeading}</h2>
          <PolicyContent locale={locale} />
        </section>
      </main>
    </BookFrame>
  );
}
