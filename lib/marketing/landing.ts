import { customChoiceGroups, packageOffer, type CustomMenu } from '../domain/catalog';
import { formatQar } from '../booking/wizard';
import type { PublicClubState } from '../infrastructure/store/types';

export const CLOSED_FIXTURE_DATE = '2026-12-24';

const COVERS: Record<string, string> = {
  mini: 'castle-bounce',
  lets: 'rainbow-sprinkler',
  max: 'dodge-drench',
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
};

/** Injects a fixed closed day in local/memory mode so availability can be demoted. */
export function clubForLanding(state: PublicClubState, showFixture: boolean): PublicClubState {
  if (!showFixture || state.blocks.some((block) => block.date === CLOSED_FIXTURE_DATE)) return state;
  return { ...state, blocks: [...state.blocks, { date: CLOSED_FIXTURE_DATE }] };
}

export function landingModel(state: PublicClubState): LandingModel {
  return {
    packages: state.packages.filter((pkg) => !pkg.hidden).map((pkg) => {
      const offer = packageOffer(pkg);
      return {
        id: pkg.id,
        label: pkg.id === 'custom' || !pkg.no ? 'Custom package' : `Package ${Number(pkg.no)}`,
        name: pkg.name,
        description: pkg.description,
        highlight: pkg.highlight,
        price: pkg.price == null ? `From ${formatQar(customFrom(state.custom))}` : formatQar(offer ?? pkg.price),
        regularPrice: offer !== undefined ? formatQar(pkg.price!) : undefined,
        insurance: formatQar(pkg.insurance),
        art: pkg.art,
        image: packageCover(pkg.art, pkg.coverItem ? state.itemImages?.[pkg.coverItem] : undefined),
        href: `/book/${pkg.id}`,
        action: pkg.id === 'custom' ? 'Build my party' : 'View & book',
      };
    }),
  };
}

export function packageCover(art: string, image?: string): string {
  if (image) return image;
  return `/assets/${COVERS[art] ?? 'castle-bounce'}.png`;
}

function customFrom(settings: CustomMenu): number {
  const required = customChoiceGroups(settings).flatMap(group =>
    [...group.options].sort((left, right) => left.price - right.price).slice(0, group.min),
  );
  return required.reduce((sum, item) => sum + item.price, 0) + settings.service + Math.min(settings.inside, settings.outside);
}
