import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import PolicyPage from '../../app/[locale]/policy/page';
import { HomeView } from '../../components/site/home';
import { PolicyContent } from '../../components/site/policy-content';
import { freshState } from '../domain/booking';
import { CLOSED_FIXTURE_DATE, clubForLanding, landingModel } from './landing';
import { createMemoryStore } from '../infrastructure/store/memory-store';
import { loadPublicClub } from '../infrastructure/store/load-public';
import { publicState, type ClubState } from '../infrastructure/store/types';

const PHONE = '+974 5555 0199';
const EMAIL = 'nora@example.com';

function clubWithContact(): ClubState {
  const state = freshState();
  return {
    ...state,
    blocks: [{ date: '2026-12-01' }],
    bookings: [{
      id: 'MS-AABBCCDDEE',
      date: '2026-12-01',
      packageId: 'mini',
      status: 'Requested',
      items: ['slide'],
      name: 'Nora',
      tel: PHONE,
      email: EMAIL,
    }],
  };
}

describe('public landing', () => {
  it('strips tel and email from the public DTO and the landing html', async () => {
    const store = createMemoryStore();
    try {
      const loaded = await store.load();
      const saved = await store.save(loaded.version, clubWithContact());
      const view = await loadPublicClub(store, true);
      const text = JSON.stringify(view);
      expect(text).not.toContain(PHONE);
      expect(text).not.toContain(EMAIL);
      expect(text).not.toContain('Nora');
      expect(text).not.toContain('"tel"');
      expect(text).not.toContain('"email"');
      expect(view.bookings).toEqual([{ date: '2026-12-01', items: ['slide'] }]);
      expect(saved.state.bookings[0]?.tel).toBe(PHONE);

      const html = renderToStaticMarkup(<HomeView model={landingModel(view)} locale="en" />);
      expect(html).not.toContain(PHONE);
      expect(html).not.toContain(EMAIL);
      expect(html).not.toContain('Nora');
      expect(html).toContain('Mini Play');
      expect(html).toContain('Let’s Play');
      expect(html).toContain('Fun to the Max');
      expect(html).toContain('Make Your Own');
      expect(html).toContain('href="/book/mini"');
      expect(html).toContain('href="/book/lets"');
      expect(html).toContain('href="/book/max"');
      expect(html).toContain('href="/book/custom"');
      expect(html).toContain('900 QAR');
      expect(html).toContain('From 1,150 QAR');
      expect(html).toContain('How it works');
      expect(html).toContain('Plan a party');
      expect(html).toContain('Make a splash');
      expect(html).toContain('Qatar');
      expect(html).not.toContain('2026-12-01');
      expect(html).not.toContain(`${CLOSED_FIXTURE_DATE} is unavailable`);
      expect(html).not.toContain('Closed dates');
      expect(html).not.toContain('Staff dashboard');
      expect(html).not.toContain('>Bookings<');
      expect(html).not.toContain('>Availability<');
    } finally {
      store.close();
    }
  });

  it('marks only future closed days unavailable and skips a hidden package', () => {
    const state = clubForLanding(publicState({
      ...freshState(),
      packages: freshState().packages.map((pkg) => pkg.id === 'lets' ? { ...pkg, hidden: true } : pkg),
      blocks: [{ date: '2020-01-01' }, { date: '2026-12-24' }, { date: '2026-12-24' }],
    }), true);
    const model = landingModel(state);
    expect(model.packages.map((pkg) => pkg.id)).toEqual(['mini', 'max', 'custom']);
    const html = renderToStaticMarkup(<HomeView model={model} locale="en" />);
    expect(html).not.toContain('2026-12-24 is unavailable');
    expect(html).not.toContain('Closed dates');
    expect(html).not.toContain('2020-01-01');
    expect(html).not.toContain('Let’s Play');
  });

  it('shows arabic home chrome and one policy language', async () => {
    const html = renderToStaticMarkup(<HomeView model={landingModel(publicState(freshState()), 'ar')} locale="ar" />);
    expect(html).toContain('حفلات الأطفال في قطر');
    expect(html).toContain('الباقات');
    expect(html).toContain('خطط حفلتك');
    expect(html).toContain('لعب صغير');
    expect(html).toContain('يلا نلعب');
    expect(html).toContain('من 1,150 QAR');
    expect(html).not.toContain('From 1,150 QAR');
    expect(html).not.toContain('Mini Play');
    expect(html).not.toContain('Let’s Play');
    expect(html).not.toContain('Plan a party');
    expect(html).not.toContain('Make a splash');

    const arabic = renderToStaticMarkup(<PolicyContent locale="ar" />);
    expect(arabic).toContain('العمر المسموح');
    expect(arabic).toContain('الأنشطة مخصصة للأطفال من عمر سنة ونصف إلى ١٠ سنوات.');
    expect(arabic).not.toContain('Age limit');
    expect(arabic).not.toContain('The setups are designed for children');

    const english = renderToStaticMarkup(<PolicyContent locale="en" />);
    expect(english).toContain('Age limit');
    expect(english).toContain('The setups are designed for children aged 1.5 to 10 years old only.');
    expect(english).not.toContain('العمر المسموح');
    expect(english).not.toContain('الأنشطة مخصصة للأطفال');

    const arabicPage = renderToStaticMarkup(await PolicyPage({ params: Promise.resolve({ locale: 'ar' }) }));
    expect(arabicPage).toContain('سياسة العملاء');
    expect(arabicPage).toContain('العمر المسموح');
    expect(arabicPage).toContain('تستخدم Mini Splash');
    expect(arabicPage).not.toContain('Customer policy');
    expect(arabicPage).not.toContain('Age limit');

    const englishPage = renderToStaticMarkup(await PolicyPage({ params: Promise.resolve({ locale: 'en' }) }));
    expect(englishPage).toContain('Customer policy');
    expect(englishPage).toContain('Back to Mini Splash');
    expect(englishPage).toContain('Age limit');
    expect(englishPage).not.toContain('سياسة العملاء');
  });
});
