import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DoneView } from '../../../app/[locale]/book/done-view';
import { AddonsStep, BookingWizard, CheckoutStep, DetailsStep } from '../../../components/booking/wizard';
import { HeroStage } from '../../../components/site/hero-stage';
import { HomeView } from '../../../components/site/home';
import { freshState, deliveryChoices, today } from '../../domain/booking';
import {
  ADDONS,
  CATALOG,
  CUSTOM,
  CUSTOM_GROUPS,
  GAMES,
  PACKAGE_BENEFITS,
  chairOptionLabel,
} from '../../domain/catalog';
import { landingModel } from '../../marketing/landing';
import { publicState } from '../../infrastructure/store/types';
import { catalogLabel } from './index';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => undefined }),
}));

const ARABIC = /[\u0600-\u06FF]/;
const SLOT = /^Item \d+$/;

/** English strings the customer UI draws from the seed. Slot codes are excluded. */
function customerVisibleEnglish(): string[] {
  const keys = new Set<string>();
  for (const pkg of CATALOG) {
    keys.add(pkg.name);
    keys.add(pkg.description);
    if (pkg.highlight) keys.add(pkg.highlight);
    for (const item of pkg.fixed) keys.add(item);
    for (const group of pkg.groups) {
      keys.add(group.name);
      for (const option of group.options) keys.add(option);
    }
  }
  for (const benefit of PACKAGE_BENEFITS) keys.add(benefit);
  for (const game of GAMES) keys.add(game);
  for (const group of CUSTOM_GROUPS) keys.add(group.name);
  for (const item of [...CUSTOM.basics, ...CUSTOM.features, ...CUSTOM.seating]) keys.add(chairOptionLabel(item.name));
  for (const addon of ADDONS) {
    keys.add(addon.label || addon.name);
    if (addon.unit) keys.add(addon.unit);
  }
  for (const choice of deliveryChoices(CUSTOM)) {
    keys.add(choice.label);
    for (const area of choice.areas) keys.add(area);
  }
  return [...keys];
}

function futureDate(): string {
  const [year, month, day] = today().split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day + 40)).toISOString().slice(0, 10);
}

describe('catalog display labels', () => {
  it('translates every seeded customer-visible name and leaves English unchanged', () => {
    const keys = customerVisibleEnglish();
    expect(keys.length).toBeGreaterThan(80);
    for (const key of keys) {
      expect(catalogLabel('en', key), key).toBe(key);
      const arabic = catalogLabel('ar', key);
      expect(arabic, key).not.toBe(key);
      expect(arabic, key).toMatch(ARABIC);
    }
  });

  it('keeps slot codes and unknown names in English', () => {
    const slots = CATALOG.flatMap((pkg) => pkg.groups.map((group) => group.item));
    expect(slots).toEqual(['Item 4', 'Item 6', 'Item 7', 'Item 1']);
    for (const slot of slots) {
      expect(slot).toMatch(SLOT);
      expect(catalogLabel('ar', slot)).toBe(slot);
    }
    expect(catalogLabel('ar', 'Play tunnel')).toBe('Play tunnel');
    expect(catalogLabel('ar', '')).toBe('');
  });

  it('uses Gulf names and keeps Mini Splash in Latin', () => {
    const lets = CATALOG.find((pkg) => pkg.id === 'lets');
    expect(lets?.name).toBe('Let\u2019s Play');
    expect(catalogLabel('ar', lets!.name)).toBe('يلا نلعب');
    expect(catalogLabel('ar', 'Mini Play')).toBe('لعب صغير');
    expect(catalogLabel('ar', 'Make Your Own')).toBe('على كيفك');
    expect(catalogLabel('ar', 'Doha')).toBe('الدوحة');
    expect(catalogLabel('ar', 'Outside Doha')).toBe('خارج الدوحة');
    expect(catalogLabel('ar', 'Al Sadd')).toBe('السد');
    expect(catalogLabel('ar', 'The Pearl')).toBe('اللؤلؤة');
    expect(catalogLabel('ar', 'Female supervisor')).toBe('مشرفة');
    expect(catalogLabel('ar', 'Small MiniSplash')).toBe('Mini Splash الصغير');
    expect(catalogLabel('ar', 'Big MiniSplash')).toBe('Mini Splash الكبير');
    expect(catalogLabel('ar', '10 chairs')).toBe('10 كراسي');
    expect(catalogLabel('ar', '15 chairs')).toBe('15 كرسي');
  });

  it('draws Arabic catalog copy on the customer surfaces and keeps posted values English', () => {
    const state = freshState();
    const mini = state.packages.find((pkg) => pkg.id === 'mini');
    const lets = state.packages.find((pkg) => pkg.id === 'lets');
    if (!mini || !lets) throw new Error('missing seeded packages');

    const home = renderToStaticMarkup(<HomeView model={landingModel(publicState(state), 'ar')} locale="ar" />);
    expect(home).toContain('لعب صغير');
    expect(home).toContain('شوي من كل شي للأطفال الصغار وطاقتهم زايدة.');
    expect(home).toContain('12 نشاط لعب');
    expect(home).toContain('يلا نلعب');
    expect(home).toContain('زحليقة تربو');
    expect(home).not.toContain('Mini Play');
    expect(home).not.toContain('Let\u2019s Play');
    expect(home).not.toContain('Turbo Slide');

    const hero = renderToStaticMarkup(<HeroStage locale="ar" />);
    expect(hero).toContain('Mini Splash الكبير');
    expect(hero).not.toContain('Big MiniSplash');

    const items = renderToStaticMarkup(
      <BookingWizard pkg={lets} state={state} initialDate={futureDate()} locale="ar" />,
    );
    expect(items).toContain('يلا نلعب');
    expect(items).toContain('فرشة أرضية');
    expect(items).toContain('مسبح الموسيقى');
    expect(items).toContain('value="Music Pool"');
    expect(items).toContain('Item 4');
    expect(items).not.toContain('>Let\u2019s Play<');

    const addons = renderToStaticMarkup(
      <AddonsStep pkg={mini} state={state} date={futureDate()} draft={{}} onDraft={() => undefined} locale="ar" />,
    );
    expect(addons).toContain('رسم على الوجه');
    expect(addons).toContain('من ساعتين');
    expect(addons).not.toContain('Face Painting');

    const details = renderToStaticMarkup(
      <DetailsStep draft={{}} settings={state.custom} onDraft={() => undefined} locale="ar" />,
    );
    expect(details).toContain('الدوحة · توصيل 100 QAR');
    expect(details).toContain('value="Al Sadd"');
    expect(details).toContain('>السد<');
    expect(details).toContain('value="Outside Doha"');
    expect(details).toContain('خارج الدوحة');
    expect(details).toContain('Building No.');
    expect(details).toContain('رقم المبنى');

    const checkout = renderToStaticMarkup(
      <CheckoutStep
        pkg={mini}
        state={state}
        date={futureDate()}
        draft={{ area: ['Al Sadd'], house: ['8'], zone: ['54'], location: ['87'] }}
        lines={[
          { name: 'Mini Play', amount: 900 },
          { name: 'Refundable insurance', amount: 250 },
          { name: 'Delivery to Al Sadd', amount: 100 },
        ]}
        total={1250}
        onDraft={() => undefined}
        locale="ar"
      />,
    );
    expect(checkout).toContain('لعب صغير');
    expect(checkout).toContain('السد');
    expect(checkout).toContain('تأمين مسترد');
    expect(checkout).toContain('التوصيل إلى السد');
    expect(checkout).not.toContain('Refundable insurance');
    expect(checkout).not.toContain('Delivery to Al Sadd');

    const done = renderToStaticMarkup(
      <DoneView
        locale="ar"
        receipt={{ id: 'MS-ABCDE12345', packageName: 'Mini Play', date: futureDate(), quote: 1250, payment: 'Card online' }}
        invoice={{ number: 'MSI-000001' }}
      />,
    );
    expect(done).toContain('لعب صغير');
    expect(done).toContain('MS-ABCDE12345');
    expect(done).toContain('بطاقة إلكترونية');
    expect(done).toContain('فاتورتك');
    expect(done).not.toContain('>Mini Play<');
    expect(done).not.toContain('Booking confirmed');
  });
});
