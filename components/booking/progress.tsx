import { WIZARD_STEPS, type WizardStep } from '../../lib/booking/wizard';
import type { AppLocale } from '../../lib/i18n/config';
import { messages, t } from '../../lib/i18n/messages';
import { Icon } from '../ui/icons';

export function Progress({ step, locale, onBack }: {
  step: WizardStep; locale: AppLocale; onBack: (step: WizardStep) => void;
}) {
  const wizard = messages(locale).wizard;
  const current = WIZARD_STEPS.indexOf(step);
  return <nav className="booking-progress" aria-label={wizard.bookingSteps}>
    <p>{t(wizard.progress, { current: current + 1, total: WIZARD_STEPS.length })}</p>
    <ol className="wizard-progress">
      {WIZARD_STEPS.map((id, i) => (
        <li key={id} aria-current={i === current ? 'step' : undefined} className={i < current ? 'complete' : undefined}>
          {i < current
            ? <button type="button" onClick={() => onBack(id)}><span><Icon name="check" /></span>{wizard.steps[id]}</button>
            : <div><span>{i + 1}</span>{wizard.steps[id]}</div>}
        </li>
      ))}
    </ol>
  </nav>;
}
