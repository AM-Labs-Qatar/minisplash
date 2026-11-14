import { packageOffer, type CustomMenu } from '../domain/catalog';
import { today } from '../domain/booking';
import type { PublicClubState } from '../infrastructure/store/types';

export const CLOSED_FIXTURE_DATE = '2026-12-24';

const COVERS: Record<string, string> = {
  mini: 'castle-bounce',
  lets: 'rainbow-sprinkler',
  max: 'double-water-slide',
  custom: 'big-minisplash',
};

export type LandingPackageCard = {
  id: string;
  label: string;
  name: string;
  description: string;
  highlight: string;
  price: string;
  regularPrice?: string;
  insurance: string;
  art: string;
  image: string;
  href: string;
  action: string;
};

export type LandingModel = {
  packages: LandingPackageCard[];
  closedDays: string[];
};

export function clubForLanding(state: PublicClubState, showFixture: boolean): PublicClubState {
  if (!showFixture || state.blocks.some((block) => block.date === CLOSED_FIXTURE_DATE)) return state;
  return { ...state, blocks: [...state.blocks, { date: CLOSED_FIXTURE_DATE }] };
}

export function landingModel(state: PublicClubState, now: string = today()): LandingModel {
  const closedDays = [...new Set(state.blocks.map((block) => block.date))]
    .filter((date) => date >= now)
    .sort();
  return {
    closedDays,
    packages: state.packages.filter((pkg) => !pkg.hidden).map((pkg) => {
      const offer = packageOffer(pkg);
      return {
      id: pkg.id,
      label: pkg.id === 'custom' || !pkg.no ? 'Custom package' : `Package ${Number(pkg.no)}`,
      name: pkg.name,
      description: pkg.description,
      highlight: pkg.highlight,
      price: pkg.price == null ? `From ${qar(customFrom(state.custom))}` : qar(offer ?? pkg.price),
      regularPrice: offer !== undefined ? qar(pkg.price!) : undefined,
      insurance: qar(pkg.insurance),
      art: pkg.art,
      image: packageCover(pkg.art),
      href: `/book/${pkg.id}`,
      action: pkg.id === 'custom' ? 'Build my party' : 'View & book',
      };
    }),
  };
}

export function packageCover(art: string): string {
  return `/assets/${COVERS[art] ?? 'castle-bounce'}.png`;
}

function qar(amount: number): string {
  return `${new Intl.NumberFormat('en-QA').format(amount)} QAR`;
}

function customFrom(settings: CustomMenu): number {
  const basics = [...settings.basics].sort((left, right) => left.price - right.price).slice(0, 2);
  const features = Math.min(...settings.features.map((item) => item.price));
  return basics.reduce((sum, item) => sum + item.price, 0) + features + settings.service + Math.min(settings.inside, settings.outside);
}
