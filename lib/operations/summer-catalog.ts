import type { ClubState } from '../infrastructure/store/types';

function substitute(items: string[], oldName: string, newName: string) {
  return [...new Set(items.map(name => name === oldName ? newName : name))];
}

/** Apply the published summer changes once to existing catalogs and retain historical orders. */
export function applySummerCatalog(state: ClubState): boolean {
  if (state.summer2026Catalog === 2) return false;
  const lets = state.packages.find(pkg => pkg.id === 'lets');
  const ride = lets?.groups.find(group => group.id === 'ride');
  if (ride && lets?.fixed.includes('Castle Bounce')) {
    const options = ride.options.filter(name => name !== 'Castle Bounce');
    if (options.length >= ride.max) ride.options = options;
  }
  const alreadyUpdated = state.summer2026Catalog === true;
  state.summer2026Catalog = 2;
  if (alreadyUpdated) return true;

  const ops = state.operations;
  const towelSkus = new Set(ops?.recipes['item:Small towels']?.map(item => item.sku));
  for (const pkg of state.packages) {
    if (pkg.id === 'mini' && pkg.age === '1½–5') pkg.age = '1½–7';
    if (pkg.id === 'max' && pkg.age === '1½–9') pkg.age = '1½–7';
    if (pkg.id === 'lets') {
      pkg.fixed = substitute(pkg.fixed, 'Gorilla Sprinkler', 'Dinosaur Sprinkler');
      for (const group of pkg.groups) {
        if (group.id === 'pool') group.options = substitute(group.options, 'Garden Pool', 'Music Pool');
        if (group.id === 'ride') group.options = substitute(group.options, 'Double Water Slide', 'Dodge & Drench');
      }
    }
    if (pkg.id === 'max') {
      const group = pkg.groups.find(item => item.id === 'inflatables');
      if (group) group.options = substitute(group.options, 'Double Water Slide', 'Dodge & Drench');
    }
    if (pkg.recommendedAddons) pkg.recommendedAddons = substitute(pkg.recommendedAddons, 'Gorilla Sprinkler', 'Dinosaur Sprinkler');
    const key = 'package:' + pkg.id;
    if (ops?.recipes[key] && ['mini', 'lets', 'max'].includes(pkg.id)) {
      ops.recipes[key] = ops.recipes[key].filter(item => !towelSkus.has(item.sku));
    }
  }
  state.custom.basics = state.custom.basics.filter(item => item.name !== 'Double Water Slide');
  const limit = state.custom.limits?.basics;
  if (limit) {
    limit.max = Math.min(limit.max, state.custom.basics.length);
    limit.min = Math.min(limit.min, limit.max);
  }
  return true;
}
