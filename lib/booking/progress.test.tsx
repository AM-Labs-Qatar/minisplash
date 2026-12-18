import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Progress } from '../../components/booking/progress';
import { WIZARD_STEPS } from './wizard';

describe('booking progress', () => {
  it.each(WIZARD_STEPS)('marks %s and links only to completed steps', step => {
    const index = WIZARD_STEPS.indexOf(step);
    const html = renderToStaticMarkup(<Progress locale="en" step={step} onBack={() => undefined} />);
    expect(html).toContain('Step ' + (index + 1) + ' of 5');
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    expect(html.match(/<button/g) ?? []).toHaveLength(index);
    expect(html.match(/<li[ >]/g)).toHaveLength(5);
  });
  it('uses the Arabic progress label and step names', () => {
    const html = renderToStaticMarkup(<Progress locale="ar" step="details" onBack={() => undefined} />);
    expect(html).toContain('الخطوة 4 من 5');
    expect(html).toContain('البيانات');
    expect(html).toContain('الباقة');
  });
});
