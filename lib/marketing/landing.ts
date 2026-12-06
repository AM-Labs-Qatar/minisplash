import { originalProductImage } from '../domain/product-images';
import { inventoryImagePath } from '../operations/evidence';
import { customChoiceGroups, packageOffer, type CustomMenu, type PartyPackage } from '../domain/catalog';
import { formatQar } from '../booking/wizard';
import type { AppLocale } from '../i18n/config';
import { messages, t } from '../i18n/messages';
import { withLocale } from '../i18n/path';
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

export function landingModel(state: PublicClubState, locale: AppLocale = 'en'): LandingModel {
  const landing = messages(locale).landing;
  return {
    packages: state.packages.filter((pkg) => !pkg.hidden).map((pkg) => {
      const offer = packageOffer(pkg);
      return {
        id: pkg.id,
        label: pkg.id === 'custom' || !pkg.no ? landing.customPackage : t(landing.packageN, { n: Number(pkg.no) }),
        name: pkg.name,
        description: pkg.description,
        highlight: pkg.highlight,
        price: pkg.price == null ? t(landing.fromPrice, { amount: formatQar(customFrom(state.custom)) }) : formatQar(offer ?? pkg.price),
        regularPrice: offer !== undefined ? formatQar(pkg.price!) : undefined,
        insurance: formatQar(pkg.insurance),
        art: pkg.art,
        image: packageCoverFor(pkg, state.itemImages),
        href: withLocale(`/book/${pkg.id}`, locale),
        action: pkg.id === 'custom' ? landing.buildParty : landing.viewBook,
      };
    }),
  };
}

export function packageCoverFor(pkg: PartyPackage, itemImages?: Record<string, string>): string {
  const image = pkg.coverImageId ? inventoryImagePath(pkg.coverImageId) : pkg.coverItem ? itemImages?.[pkg.coverItem] ?? originalProductImage(pkg.coverItem) ?? undefined : undefined;
  return packageCover(pkg.art, image);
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
