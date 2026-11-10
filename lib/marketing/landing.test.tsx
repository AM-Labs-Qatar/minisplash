import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HomeView } from '../../components/site/home';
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

      const html = renderToStaticMarkup(<HomeView model={landingModel(view, '2026-11-08')} />);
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
    const model = landingModel(state, '2026-11-08');
    expect(model.closedDays).toEqual(['2026-12-24']);
    expect(model.packages.map((pkg) => pkg.id)).toEqual(['mini', 'max', 'custom']);
    const html = renderToStaticMarkup(<HomeView model={model} />);
    expect(html).not.toContain('2026-12-24 is unavailable');
    expect(html).not.toContain('Closed dates');
    expect(html).not.toContain('2020-01-01');
    expect(html).not.toContain('Let’s Play');
  });
});
