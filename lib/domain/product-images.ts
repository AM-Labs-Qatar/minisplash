const PHOTOS = new Set([
  'water-guns', 'shaded-pool', 'infinity-slide', 'small-minisplash', 'sand-water-table',
  'shark-pool-with-sprinkler', 'face-painting', 'bubble-machine', 'dinosaur-sprinkler',
  'bubble-foam-liquid', 'waterfall-wall', 'castle-bounce', 'monster-knockout', 'space-sprinkler',
  'ball-pit', 'dodge-drench', 'palm-slide', 'little-seesaw', 'corner-house', 'foam-machine',
  'sunshade-pool', 'turbo-slide', 'rainbow-sprinkler', 'giant-connect-4', 'bouncy-pool',
  'garden-pool', 'double-water-slide', 'sunglasses-rental', 'candy-pool', 'big-minisplash',
  'hoop-pool', 'gorilla-sprinkler', 'slide', 'table-2-chairs', 'fb-sport', 'table-6-chairs',
  'happy-hop', 'roller-coaster',
]);

export function originalProductImage(name: string): string | null {
  if (name === 'Bubble Liquid' || name === 'Foam Liquid') return '/assets/bubble-foam-liquid.png';
  if(name==='Water Filter') return '/assets/water-filter.svg';
  if (name === 'Music Pool') return '/assets/garden-pool.png';
  if (/^\d+ kids$/i.test(name) || name === 'Chair Only') return '/assets/chairs.png';
  if (name === 'Table Only') return '/assets/table-6-chairs.png';
  const slug = name.toLowerCase().replace(/\s*\([^)]*\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return PHOTOS.has(slug) ? `/assets/${slug}.png` : null;
}

/** Castle Bounce returns to its original catalog image until management saves a new override. */
export function customerImage(item: { name: string; imageUrl?: string; customerImageEdited?: boolean }): string | null {
  if (item.name === 'Castle Bounce' && !item.customerImageEdited) return originalProductImage(item.name);
  return item.imageUrl || originalProductImage(item.name);
}
