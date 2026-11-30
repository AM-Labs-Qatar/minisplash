export type HourlyRate = {
  baseHours: number;
  extraQar: number;
};

export type Addon = {
  name: string;
  price: number;
  unit?: string;
  max?: number;
  label?: string;
  hourly?: HourlyRate;
};

export const GAMES = ['Slide','Shaded Pool','Little Seesaw','Sand & Water Table','Table & 2 Chairs','Roller Coaster','Waterfall Wall','Corner House','Ball Pit'];
export const CATALOG = [
  {id:'mini', no:'01', name:'Mini Play', price:900, insurance:250, age:'1½–7',badge:'Little splashers', art:'mini', description:'A little bit of everything for little kids with big energy.', highlight:'12 play activities',
    fixed:['Slide','Shaded Pool','Little Seesaw','Sand & Water Table','Table & 2 Chairs','Corner House','Waterfall Wall','Ball Pit','Roller Coaster','Bubble Machine (1 bottle)','Shark Pool with Sprinkler','Castle Bounce'], groups:[]},
  {id:'lets', no:'02', name:'Let’s Play', price:1400, insurance:250, age:'1½–7',badge:'Mix it up', art:'lets', description:'Sprinklers, giant games and three ways to make it your own.', highlight:'3 customizable choices',
    fixed:['Rainbow Sprinkler','Giant Connect 4','Dinosaur Sprinkler','Castle Bounce',...GAMES],
    groups:[
      {id:'pool', item:'Item 4', name:'Pool', min:1,max:1,options:['Music Pool','Candy Pool','Hoop Pool']},
      {id:'ride', item:'Item 6', name:'Inflatable', min:1,max:1,options:['Turbo Slide','Dodge & Drench']},
      {id:'machine', item:'Item 7', name:'Party machine (1 bottle)', min:1,max:1,options:['Bubble Machine','Foam Machine']}
    ]},
  {id:'max', no:'03', name:'Fun to the Max', price:1850, insurance:250, age:'1½–7',badge:'Go big', art:'max', description:'Two big inflatables, a shaded pool, bubbles and foam.', highlight:'Pick 2 of 6 inflatables',
    fixed:['Giant Connect 4','Sunshade Pool','Table & 6 Chairs','Bubble Machine (1 bottle)','Foam Machine (1 bottle)',...GAMES],
    groups:[{id:'inflatables',item:'Item 1',name:'Inflatables',min:2,max:2,options:['Happy Hop','Turbo Slide','FB Sport','Dodge & Drench','Small MiniSplash','Infinity Slide']}]},
  {id:'custom', no:'04', name:'Make Your Own', price:null, insurance:250, badge:'Your rules', art:'custom', description:'Build a party from the ground up, from inflatables to seating.', highlight:'Build your own lineup',
    fixed:[], groups:[]}
];
export const CUSTOM = {
  basics:[{name:'Happy Hop',price:300},{name:'Turbo Slide',price:300},{name:'FB Sport',price:300},{name:'Castle Bounce',price:300},{name:'Dodge & Drench',price:300}],
  features:[{name:'Small MiniSplash',price:500},{name:'Big MiniSplash',price:750},{name:'Infinity Slide',price:350}],
  seating:[{name:'10 kids',price:200},{name:'15 kids',price:290},{name:'20 kids',price:380},{name:'25 kids',price:500}],
  service:100, inside:100, outside:150, games:500, chair:25
};

// Keep the existing option keys for saved bookings and stock mappings.
export function chairOptionQuantity(name: string): number {
  return Number(/^(\d+) kids$/i.exec(name)?.[1] ?? 0);
}

export function chairOptionLabel(name: string): string {
  const quantity = chairOptionQuantity(name);
  return quantity ? quantity + ' chairs' : name;
}

export const ADDONS: Addon[] = [
  {name:'Water Guns (5)',price:20,unit:'set of 5',max:20},
  {name:'Monster Knockout',price:30},
  {name:'Space Sprinkler',price:50},
  {name:'Bouncy Pool',price:100},
  {name:'Rainbow Sprinkler',price:100},
  {name:'Giant Connect 4',price:50},
  {name:'Garden Pool',price:90},
  {name:'Candy Pool',price:90},
  {name:'Hoop Pool',price:90},
  {name:'Castle Bounce',price:150},
  {name:'Dodge & Drench',price:250},
  {name:'Turbo Slide',price:350},
  {name:'Double Water Slide',price:400},
  {name:'Happy Hop',price:500},
  {name:'Bubble Machine',price:250,unit:'includes 1 bottle'},
  {name:'Foam Machine',price:250,unit:'includes 1 bottle'},
  {name:'Sunshade Pool',price:90},
  {name:'Dinosaur Sprinkler',price:50},
  {name:'Face Painting',price:300,max:8,hourly:{baseHours:2,extraQar:50}},
  ...CUSTOM.seating.map(item=>({...item,label:chairOptionLabel(item.name)})),
  {name:'Chair Only',price:25,unit:'per chair',max:100},
  {name:'Table Only',price:50,unit:'per table',max:20},
  {name:'Small MiniSplash',price:500},
  {name:'Big MiniSplash',price:750},
  {name:'Infinity Slide',price:350},
  {name:'Sunglasses Rental',price:5,unit:'per pair',max:100},
  {name:'FB Sport',price:400},
  {name:'Bubble Liquid',price:50,unit:'per bottle',max:20},
  {name:'Foam Liquid',price:50,unit:'per bottle',max:20},
  {name:'Palm Slide',price:400},
  {name:'Water Filter',price:50}
];
export const FEATURED = {
  mini:['Water Guns (5)','Face Painting','Water Filter'],
  lets:['Face Painting','Monster Knockout','Water Filter'],
  max:['Foam Liquid','Face Painting','Water Filter'],
  custom:['Space Sprinkler','Face Painting','Water Guns (5)']
};

export const PACKAGE_BENEFITS = ['Floor mat', 'Artificial grass', 'Fencing', 'Female supervisor'] as const;

export type PartyPackage = {
  id: string;
  no: string;
  name: string;
  price: number | null;
  insurance: number;
  age?: string;
  badge?: string;
  art: string;
  description: string;
  highlight: string;
  fixed: string[];
  groups: { id: string; item: string; name: string; min: number; max: number; options: string[] }[];
  benefits?: string[];
  coverItem?: string;
  coverImageId?: string;
  offerPrice?: number;
  hidden?: boolean;
  recommendedAddons?: string[];
};

export function packageBenefits(pkg: PartyPackage): readonly string[] {
  return pkg.benefits ?? (['mini', 'lets', 'max'].includes(pkg.id) ? PACKAGE_BENEFITS : []);
}

export function blankPackage(no = ''): PartyPackage {
  return { id: '', no, name: '', description: '', highlight: '', price: 0, insurance: 250,
    art: 'new', hidden: true, fixed: [], groups: [], benefits: [] };
}
export const CUSTOM_GROUPS = [
  { id: 'basics', name: 'Party inflatables', min: 2, max: Infinity },
  { id: 'features', name: 'Feature inflatables', min: 1, max: Infinity },
  { id: 'seating', name: 'Chairs', min: 0, max: 1 },
] as const;

export type CustomMenu = typeof CUSTOM & {
  limits?: Partial<Record<(typeof CUSTOM_GROUPS)[number]['id'], { min: number; max: number }>>;
};

export function customChoiceGroups(menu: CustomMenu) {
  return CUSTOM_GROUPS.map(group => ({
    ...group, ...menu.limits?.[group.id], options: menu[group.id],
  }));
}

export function packageOffer(pkg: PartyPackage): number | undefined {
  const offer = pkg.offerPrice;
  return pkg.id !== 'custom' && pkg.price !== null && offer !== undefined &&
    Number.isInteger(offer) && offer >= 0 && offer < pkg.price ? offer : undefined;
}

export function packageRecommendations(pkg: PartyPackage): string[] {
  const names = pkg.recommendedAddons ?? FEATURED[pkg.id as keyof typeof FEATURED] ?? [];
  return [...new Set(names.flatMap(name => name === 'Bubble/Foam Liquid' ? ['Foam Liquid', 'Bubble Liquid'] : [name === 'Gorilla Sprinkler' ? 'Dinosaur Sprinkler' : name]))].slice(0, 4);
}
