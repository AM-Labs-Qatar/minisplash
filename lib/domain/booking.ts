import {englishDigits,qatarPhone,POLICY_VERSION} from './customer-policy';
import { packageOffer, customChoiceGroups, chairOptionLabel, chairOptionQuantity, ADDONS, CATALOG, CUSTOM, GAMES, packageRecommendations, type Addon, type CustomMenu, type PartyPackage } from './catalog';
import { warehouseCovers, warehouseItemArchived, type PublicWarehouse } from '../operations/booking-stock';

declare const isoDateBrand: unique symbol;

export type IsoDate = string & { readonly [isoDateBrand]: 'IsoDate' };

export function parseIsoDate(value: string): IsoDate | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  if (Number.isNaN(Date.parse(value))) return null;
  if (new Date(value).toISOString().slice(0, 10) !== value) return null;
  return value as IsoDate;
}

export function today(now: Date = new Date()): IsoDate {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Qatar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const bag: Record<string, string> = {};
  for (const part of parts) bag[part.type] = part.value;
  const parsed = parseIsoDate(`${bag.year}-${bag.month}-${bag.day}`);
  if (!parsed) throw new Error('Asia/Qatar date was not YYYY-MM-DD');
  return parsed;
}

export type FieldBag = {
  get(name: string): string | null;
  getAll(name: string): string[];
  has(name: string): boolean;
};

export const BOOKING_STATUSES = ['Requested', 'Confirmed', 'Completed', 'Cancelled'] as const;

export type BookingHold = {
  id: string;
  date: string;
  packageId: string;
  items?: string[];
  stockTracked?: boolean;
};

export type StoredBooking = BookingHold & { status: string };

export type AppState = {
  packages: PartyPackage[];
  custom: CustomMenu;
  bookings: StoredBooking[];
  blocks: { date: string }[];
  itemImages?: Record<string, string>;
  stockBlocks?: { baseline: string[]; days: Record<string, string[]> };
  daily: Record<string, { packages?: string[]; items?: string[] }>;
  /** When set, customer availability uses warehouse free quantity instead of exclusive item locks. */
  warehouse?: PublicWarehouse;
};

export type QuoteLine = { name: string; amount: number | null };
export type DeliveryQuote = { area: string; zone: 'inside' | 'outside'; fee: number };
export type Availability = 'Past date' | 'Closed' | 'Available' | 'Unavailable';

export type BookingQuote = {
  errors: string[];
  lines: QuoteLine[];
  chosen: string[];
  delivery: DeliveryQuote | null;
  total: number;
  items: string[];
  inventorySources: Array<{ key: string; quantity: number }>;
};

export type Pin = { lat: number; lng: number };

export const QATAR_BOUNDS = {
  minLat: 24.4,
  maxLat: 26.3,
  minLng: 50.5,
  maxLng: 52,
} as const;

export const GAMES_BUNDLE = { min: 5, max: 9 } as const;
type Stock = {
  closed: boolean;
  packages: Set<string>;
  items: Set<string>;
  reserved: Set<string>;
  unavailableSources: Set<string>;
  legacyHold: boolean;
  bookings: StoredBooking[];
};
type GroupConfig = {
  id: string;
  name: string;
  min: number;
  max: number;
  options: Array<string | { name: string }>;
};

const DELIVERY_CATEGORIES = {
  A: [
    "Al Sadd", "Bin Mahmoud", "Msheireb", "Al Mirqab", "Najma", "Al Mansoura", "Al Doha Al Jadeeda",
    "Umm Ghuwailina", "Ras Abu Aboud", "Old Airport", "Al Hilal", "Fereej Bin Mahmoud", "Fereej Abdul Aziz", "Fereej Al Nasr", "Fereej Al Soudan", "Fereej Bin Omran", "Fereej Al Ali", "Al Waab", "Aspire Zone", "Al Aziziyah", "Mesaimeer", "Abu Hamour", "Ain Khaled", "Al Mamoura", "West Bay", "Al Dafna",
    "Onaiza", "Katara", "The Pearl", "Legtaifiya", "Lusail Marina", "Fox Hills", "Madinat Khalifa North", "Madinat Khalifa South",
  ],
  B: [
    "Al Wakrah", "Al Wukair", "Al Mashaf", "Ezdan Village Wakrah", "Barwa Village", "Barwa Al Baraha",
    "Umm Salal Ali", "Umm Salal Mohammed", "Al Kheesa", "Izghawa", "Al Egla", "Rawdat Al Hamama", "Al Duhail", "Al Markhiya", "Hazm Al Markhiya", "Leabaib", "Umm Lekhba", "Wadi Al Banat", "Old Al Rayyan", "New Al Rayyan", "Al Luqta", "Al Gharrafa", "Muaither", "Al Shahaniya Town",
  ],
  C: [
    "Al Khor", "Al Thakhira", "Ras Laffan Housing", "Mesaieed City", "Mesaieed Industrial Area", "Birkat Al Awamer", "Sealine Entrance", "Al Karaana", "Al Jemailiya", "Dukhan Camp", "Umm Bab", "Al Sheehaniya", "Al Rekayat",
  ],
  D: [
    "Al Ruwais", "Abu Dhalouf", "Al Ghariya", "Fuwairit", "Al Ghuwairiya", "Ras Laffan Industrial City",
    "Al Zubarah", "Al Jumail", "Dukhan Town", "Abu Samra Border", "Sealine Resort Area", "Inland Sea (Khor Al Adaid)", "Al Rekayat (Mall of Qatar)", "Al Utouriya",
  ],
};

const DELIVERY_AREAS = {
  inside: [...DELIVERY_CATEGORIES.A, ...DELIVERY_CATEGORIES.B, "Other Doha"],
  outside: [...DELIVERY_CATEGORIES.C, ...DELIVERY_CATEGORIES.D, "Outside Doha"],
};

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function selection(data: FieldBag, id: string): string[] {
  return data.getAll('opt-' + id).filter(Boolean);
}

function seatingItem(name: string): boolean {
  return chairOptionQuantity(name) > 0;
}

export function itemKey(name: string): string {
  if (seatingItem(name) || name === 'Table & 6 Chairs') return 'seating-set';
  if (name === 'Chair Only') return 'chair-only';
  return name.toLowerCase().replace(/\s*\(1 bottle\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function optionValue(name: string): string {
  return 'addon-' + itemKey(name);
}

export function parseLocationPin(value: string | null): Pin | null {
  if (typeof value !== 'string' || !/^\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*$/.test(value)) return null;
  const [lat, lng] = value.split(',').map(Number) as [number, number];
  if (lat < QATAR_BOUNDS.minLat || lat > QATAR_BOUNDS.maxLat || lng < QATAR_BOUNDS.minLng || lng > QATAR_BOUNDS.maxLng) return null;
  return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
}

export function deliveryChoices(settings: CustomMenu): Array<{ zone: 'inside' | 'outside'; label: string; fee: number; areas: string[] }> {
  return (['inside', 'outside'] as const).map((zone) => ({
    zone,
    label: zone === 'inside' ? 'Doha' : 'Outside Doha',
    fee: settings[zone],
    areas: [...DELIVERY_AREAS[zone]],
  }));
}

export function addonField(name: string): string {
  return optionValue(name);
}

function bookingDelivery(data: FieldBag, settings: CustomMenu): DeliveryQuote | null {
  const area = data.get('area');
  const zone = (Object.keys(DELIVERY_AREAS) as Array<keyof typeof DELIVERY_AREAS>).find(
    (key) => area !== null && DELIVERY_AREAS[key].includes(area),
  );
  if (!zone || area === null) return null;
  return { area, zone, fee: settings[zone] };
}

function lineTotal(lines: QuoteLine[]): number {
  return lines.reduce((sum, line) => sum + (line.amount ?? 0), 0);
}

function quote(pkg: PartyPackage, settings: CustomMenu, data: FieldBag) {
  const errors: string[] = [];
  const lines: QuoteLine[] = [];
  const chosen: string[] = [];

  function group(config: GroupConfig): string[] {
    const picks = selection(data, config.id);
    const allowed = config.options.map((option) => (typeof option === 'string' ? option : option.name));
    if (new Set(picks).size !== picks.length || picks.some((name) => !allowed.includes(name))) {
      errors.push('Review the available options for ' + config.name + '.');
      return [];
    }
    if (picks.length < config.min || picks.length > config.max) {
      const count = config.min === config.max ? 'exactly ' + config.min : config.max === Infinity ? 'at least ' + config.min : 'up to ' + config.max;
      errors.push('Choose ' + count + ' for ' + config.name + '.');
    }
    if (picks.length) chosen.push(config.name + ': ' + picks.map(chairOptionLabel).join(', '));
    return picks;
  }

  if (pkg.id === 'custom') {
    for (const config of customChoiceGroups(settings)) {
      const { options } = config;
      const picks = group(config);
      for (const pick of picks) {
        const item = options.find((entry) => entry.name === pick);
        lines.push({ name: chairOptionLabel(pick), amount: item!.price });
      }
    }
    if (data.has('games')) {
      const picks = group({ id: 'games', name: 'Games', min: GAMES_BUNDLE.min, max: GAMES_BUNDLE.max, options: GAMES });
      if (picks.length) lines.push({ name: 'Games bundle', amount: settings.games });
    }
    const chairs = Number(data.get('chairs') || 0);
    if (!Number.isInteger(chairs) || chairs < 0 || chairs > 100) errors.push('Enter between 0 and 100 extra chairs.');
    else if (chairs) {
      lines.push({ name: chairs + ' extra ' + (chairs === 1 ? 'chair' : 'chairs'), amount: chairs * settings.chair });
      chosen.push('Extra chairs: ' + chairs);
    }
    lines.push({ name: 'Service and staff', amount: settings.service });
  } else {
    lines.push({ name: pkg.name, amount: pkg.price });
    const offer = packageOffer(pkg);
    if (offer !== undefined && pkg.price !== null) {
      lines.push({ name: 'Package discount', amount: offer - pkg.price });
    }
  }
  pkg.groups.forEach(group);

  lines.push({ name: 'Refundable insurance', amount: pkg.insurance });
  const delivery = bookingDelivery(data, settings);
  if (delivery) lines.push({ name: 'Delivery to ' + delivery.area, amount: delivery.fee });
  return { errors, lines, chosen, delivery, total: lineTotal(lines) };
}

export function isInsuranceLine(line: Pick<QuoteLine, 'name'>): boolean {
  return /^refundable insurance$/i.test(line.name);
}

/** Package + add-ons + delivery, without refundable insurance (shown only at checkout). */
export function bookingProgressTotal(lines: QuoteLine[]): number {
  return lineTotal(lines.filter((line) => !isInsuranceLine(line)));
}

export function bookingStartingTotal(pkg: PartyPackage, settings: CustomMenu): number {
  return bookingProgressTotal(quote(pkg, settings, dataView({})).lines);
}

function dailyStock(state: Pick<AppState, 'bookings' | 'blocks' | 'daily' | 'stockBlocks'>, date: string, except?: string): Stock {
  const day = state.daily?.[date] || {};
  const bookings = state.bookings.filter(
    (booking) => booking.date === date && booking.status !== 'Cancelled' && (except === undefined || booking.id !== except),
  );
  return {
    closed: state.blocks.some((block) => block.date === date),
    packages: new Set(day.packages || []),
    items: new Set(day.items || []),
    reserved: new Set(bookings.filter(booking => !booking.stockTracked).flatMap((booking) => booking.items || [])),
    unavailableSources: new Set(state.stockBlocks?.days[date] ?? state.stockBlocks?.baseline),
    legacyHold: bookings.some((booking) => !Array.isArray(booking.items)),
    bookings,
  };
}

export type DayStockView = {
  closed: boolean;
  packages: string[];
  items: string[];
  reserved: string[];
  activeBookings: number;
};

export function dayStock(state: Pick<AppState, 'bookings' | 'blocks' | 'daily' | 'stockBlocks'>, date: string): DayStockView {
  const stock = dailyStock(state, date);
  return {
    closed: stock.closed,
    packages: [...stock.packages],
    items: [...stock.items],
    reserved: [...stock.reserved],
    activeBookings: stock.bookings.length,
  };
}

function openItem(stock: Stock, name: string, warehouse?: PublicWarehouse, date?: string): boolean {
  const id = itemKey(name);
  if (warehouseItemArchived(warehouse, name) || stock.items.has(id) || stock.unavailableSources.has('item:' + name) || stock.reserved.has(id)) return false;
  if (!warehouse || !date) return true;
  return warehouseCovers(warehouse, [{ key: 'item:' + name, quantity: 1 }], date);
}

function packageGroups(pkg: PartyPackage, settings: CustomMenu) {
  return pkg.id === 'custom'
    ? [...customChoiceGroups(settings).map(group => ({ ...group, options: group.options.map(item => item.name) })), ...pkg.groups]
    : pkg.groups;
}

function groupAvailable(group: { options: string[]; min: number }, stock: Stock, warehouse?: PublicWarehouse, date?: string): boolean {
  return new Set(group.options.filter((name) => openItem(stock, name, warehouse, date)).map(itemKey)).size >= group.min;
}

function packageSources(pkg: PartyPackage): Array<{ key: string; quantity: number }> {
  return [
    { key: `package:${pkg.id}`, quantity: 1 },
    ...pkg.fixed.map((name) => ({ key: 'item:' + name, quantity: 1 })),
  ];
}

function packageAvailable(pkg: PartyPackage, settings: CustomMenu, stock: Stock, warehouse?: PublicWarehouse, date?: string): boolean {
  if (pkg.hidden || stock.closed || stock.legacyHold || stock.packages.has(pkg.id) || stock.unavailableSources.has('package:' + pkg.id)) return false;
  if (!pkg.fixed.every((name) => openItem(stock, name, warehouse, date))) return false;
  if (warehouse && date && !warehouseCovers(warehouse, packageSources(pkg), date)) return false;
  return packageGroups(pkg, settings).every((group) => groupAvailable(group, stock, warehouse, date));
}

export function packageAvailabilityDetails(pkg: PartyPackage, state: AppState, date: string) {
  const stock = dailyStock(state, date);
  const warehouse = state.warehouse;
  const messages = [
    ...(pkg.hidden ? ['Hidden from the customer site'] : []),
    ...(stock.closed ? ['Date closed by staff'] : []),
    ...(stock.packages.has(pkg.id) ? ['Package blocked by staff for this date'] : []),
    ...(stock.legacyHold ? ['An older booking is holding this date'] : []),
  ];
  const sources = new Map<string, string>();
  const addItem = (name: string) => {
    const key = 'item:' + name;
    if (stock.items.has(itemKey(name))) sources.set(key, 'Blocked by staff for this date');
    else if (stock.reserved.has(itemKey(name))) sources.set(key, 'Held by an existing booking');
    else if (stock.unavailableSources.has(key)) sources.set(key, 'Not enough bookable stock');
    else if (warehouse && !warehouseCovers(warehouse, [{ key, quantity: 1 }], date)) sources.set(key, 'Not enough bookable stock');
  };
  const packageSource = 'package:' + pkg.id;
  if (stock.unavailableSources.has(packageSource)) sources.set(packageSource, 'Not enough setup stock');
  else if (warehouse && !warehouseCovers(warehouse, [{ key: packageSource, quantity: 1 }], date)) sources.set(packageSource, 'Not enough setup stock');
  pkg.fixed.forEach(addItem);
  for (const group of packageGroups(pkg, state.custom)) {
    if (!groupAvailable(group, stock, warehouse, date)) {
      messages.push(`${group.name}: needs at least ${group.min} available option${group.min === 1 ? '' : 's'}`);
      group.options.forEach(addItem);
    }
  }
  return { available: packageAvailable(pkg, state.custom, stock, warehouse, date), messages, sources: [...sources] };
}

function bookingItems(pkg: PartyPackage, data: FieldBag): string[] {
  const names = [...pkg.fixed];
  for (const key of pkg.groups.map((group) => group.id)) names.push(...data.getAll('opt-' + key).filter(Boolean));
  if (pkg.id === 'custom') {
    for (const key of ['basics', 'features']) names.push(...data.getAll('opt-' + key).filter(Boolean));
    if (data.has('games')) names.push(...data.getAll('opt-games').filter(Boolean));
  }
  return names;
}

function listedForPackage(packageId: string, name: string): boolean {
  if (packageId !== 'custom') return true;
  return !seatingItem(name) && name !== 'Chair Only';
}

function availableAddons(pkg: PartyPackage, data: FieldBag, stock: Stock, settings: CustomMenu, warehouse?: PublicWarehouse, date?: string): Addon[] {
  const names = bookingItems(pkg, data);
  const included = new Set(names.map(itemKey));
  const packageItems = [{ key: 'package:' + pkg.id, quantity: 1 }, ...names.map(name => ({ key: 'item:' + name, quantity: 1 }))];
  return ADDONS.filter((item) => {
    if (!listedForPackage(pkg.id, item.name) || included.has(itemKey(item.name)) || !openItem(stock, item.name, warehouse, date)) return false;
    return !seatingItem(item.name) || !warehouse || !date
      || warehouseCovers(warehouse, [...packageItems, { key: 'item:' + item.name, quantity: 1 }], date);
  })
    .map((item) => (item.name === 'Chair Only' ? { ...item, price: settings.chair } : item));
}

export function dataView(data: Record<string, string[]>): FieldBag {
  return {
    get: (name) => data[name]?.[0] ?? null,
    getAll: (name) => data[name] ?? [],
    has: (name) => Object.hasOwn(data, name),
  };
}

export function bookingDetails(data: FieldBag, delivery: DeliveryQuote | null) {
  const fields = Object.fromEntries(
    ['name', 'tel', 'email', 'location', 'notes'].map((key) => [key, (data.get(key) || '').trim()]),
  );
  const address={building:englishDigits(data.get('house')||'').trim(),zone:englishDigits(data.get('zone')||'').trim(),street:englishDigits(data.get('location')||'').trim()};
  return { ...fields, tel:'+974 '+qatarPhone(fields.tel||''),address,location:`Building ${address.building}, Zone ${address.zone}, Street ${address.street}`, policyAcceptance:data.get('termsAccepted')==='yes'?{version:POLICY_VERSION,acceptedAt:new Date().toISOString(),name:fields.name}:null,delivery, pin: parseLocationPin(data.get('pin')) };
}

export function itemOpenOn(state: AppState, date: string, name: string): boolean {
  return openItem(dailyStock(state, date), name, state.warehouse, date);
}

export function openGameCount(state: AppState, date: string): number {
  const stock = dailyStock(state, date);
  return GAMES.filter((name) => openItem(stock, name, state.warehouse, date)).length;
}

export function addonMenu(pkg: PartyPackage, state: AppState, draft: Record<string, string[]>, date: string): { featured: Addon[]; seating: Addon[]; rest: Addon[] } {
  const options = availableAddons(pkg, dataView(draft), dailyStock(state, date), state.custom, state.warehouse, date);
  const favorites = packageRecommendations(pkg);
  const priority = favorites
    .map((name) => options.find((item) => item.name === name))
    .filter((item): item is Addon => Boolean(item));
  const featured = priority.filter(item => !seatingItem(item.name)).slice(0, 4);
  const seating = options.filter((item) => seatingItem(item.name));
  const featuredNames = new Set(featured.map((item) => item.name));
  const rest = options.filter((item) => !featuredNames.has(item.name) && !seatingItem(item.name));
  return { featured, seating, rest };
}

/** Catalog name keys for the Availability desk (not warehouse SKUs). */
export function sellableItems(state: AppState): { id: string; name: string }[] {
  const names = new Map<string, string>();
  const add = (name: string) => {
    const label = seatingItem(name) || name === 'Table & 6 Chairs' ? 'Tables & Chairs Sets' : name.replace(/ \(1 bottle\)$/, '');
    names.set(itemKey(name), label);
  };
  for (const pkg of state.packages) {
    pkg.fixed.forEach(add);
    pkg.groups.forEach((group) => group.options.forEach(add));
  }
  for (const option of [...state.custom.basics, ...state.custom.features, ...state.custom.seating, ...ADDONS]) add(option.name);
  return [...names].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
}

export function availability(state: AppState, date: string): Availability {
  if (!date || date < today()) return 'Past date';
  const stock = dailyStock(state, date);
  if (stock.closed) return 'Closed';
  return state.packages.some((pkg) => packageAvailable(pkg, state.custom, stock, state.warehouse, date)) ? 'Available' : 'Unavailable';
}

export type HourlyQuote = {
  hours: number;
  amount: number;
  hoursLabel: string;
};

export function hourlyQuote(addon: Addon, quantity: number): HourlyQuote | null {
  if (!addon.hourly) return null;
  if (!Number.isInteger(quantity) || quantity < 1) return null;
  const hours = addon.hourly.baseHours + quantity - 1;
  const amount = addon.price + (quantity - 1) * addon.hourly.extraQar;
  return { hours, amount, hoursLabel: String(hours) + ' hours' };
}

export function bookingQuote(pkg: PartyPackage, state: AppState, draft: Record<string, string[]>, date: string): BookingQuote {
  const data = dataView(draft);
  const stock = dailyStock(state, date);
  const result = quote(pkg, state.custom, data);
  const names = bookingItems(pkg, data);
  const inventorySources = names.map(name => ({ key: 'item:' + name, quantity: 1 }));
  const errors = [...result.errors];
  if (!packageAvailable(pkg, state.custom, stock, state.warehouse, date)) errors.push('This package is unavailable for your date.');
  if (names.some((name) => !openItem(stock, name, state.warehouse, date))) errors.push('Some of your items are no longer available for this date.');
  if (state.warehouse && !warehouseCovers(state.warehouse, [{ key: `package:${pkg.id}`, quantity: 1 }, ...inventorySources], date)) {
    errors.push('Not enough stock is free for this package on your date.');
  }
  const options = availableAddons(pkg, data, stock, state.custom, state.warehouse, date);
  const seating = ADDONS.filter((item) => seatingItem(item.name));
  const seatingChoice = data.get('addon-seating-set');
  const selected = [
    ...ADDONS.filter((item) => !seatingItem(item.name) && Number(data.get(optionValue(item.name))) > 0),
    ...seating.filter((item) => item.name === seatingChoice),
  ];
  if (seatingChoice && !seating.some((item) => item.name === seatingChoice)) errors.push('Choose a listed seating set.');
  for (const item of selected) {
    const available = options.find((option) => option.name === item.name);
    if (!available) {
      errors.push(chairOptionLabel(item.name) + ' is no longer available as an add-on.');
      continue;
    }
    const quantity = seatingItem(item.name) ? 1 : Number(data.get(optionValue(item.name)));
    const max = item.max || 1;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > max) {
      errors.push('Review the quantity for ' + item.name + '.');
      continue;
    }
    const hourly = hourlyQuote(available, quantity);
    const suffix = hourly ? ', ' + hourly.hoursLabel : quantity > 1 ? ' × ' + quantity : '';
    const amount = hourly ? hourly.amount : available.price * quantity;
    const label = (available.label || item.name) + suffix;
    result.lines.push({ name: label, amount });
    result.chosen.push('Add-on: ' + label);
    names.push(item.name);
    inventorySources.push({ key: 'item:' + item.name, quantity: hourly ? 1 : quantity });
  }
  if (pkg.id === 'custom') {
    const customExtras = [...data.getAll('opt-seating').filter(Boolean)];
    if (Number(data.get('chairs') || 0) > 0) customExtras.push('Chair Only');
    if (customExtras.some((name) => !openItem(stock, name, state.warehouse, date))) errors.push('Your selected seating is unavailable for this date.');
    names.push(...customExtras);
    inventorySources.push(...customExtras.map(name => ({key: 'item:' + name, quantity: name === 'Chair Only' ? Number(data.get('chairs')) : 1})));
  }
  if (state.warehouse && names.some(name => seatingItem(name) || name === 'Chair Only')
    && !warehouseCovers(state.warehouse, [{ key: 'package:' + pkg.id, quantity: 1 }, ...inventorySources], date)) {
    errors.push('There isn’t enough stock for the selected chairs and other items on this date.');
  }
  return {
    ...result,
    errors: [...new Set(errors)],
    items: [...new Set(names.map(itemKey))],
    inventorySources,
    total: lineTotal(result.lines),
  };
}

export type DetailField = 'name' | 'tel' | 'email' | 'area' | 'house' | 'zone' | 'location' | 'pin';

const DETAIL_FIELD_ORDER: DetailField[] = ['name', 'tel', 'email', 'area', 'house', 'zone', 'location', 'pin'];

/** Per-field party details errors for inline form UI. */
export function detailFieldErrors(data: FieldBag): Partial<Record<DetailField, string>> {
  const errors: Partial<Record<DetailField, string>> = {};
  if (!data.get('name')?.trim()) errors.name = 'Enter your full name.';
  const tel = qatarPhone(data.get('tel') || '');
  if (!/^[34567]\d{7}$/.test(tel)) errors.tel = 'Enter a valid 8-digit Qatar mobile number.';
  const email = (data.get('email') || '').trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Enter a valid email address.';
  if (!Object.values(DELIVERY_AREAS).some((areas) => areas.includes(data.get('area') || ''))) errors.area = 'Select a delivery area.';
  if (!/^\d{1,6}$/.test(englishDigits(data.get('house') || ''))) errors.house = 'Enter the building number.';
  if (!/^\d{1,6}$/.test(englishDigits(data.get('zone') || ''))) errors.zone = 'Enter the zone number.';
  if (!/^\d{1,6}$/.test(englishDigits(data.get('location') || ''))) errors.location = 'Enter the street number.';
  if (!parseLocationPin(data.get('pin'))) errors.pin = 'Drop a delivery pin on the map in Qatar.';
  return errors;
}

export function validDetails(data: FieldBag): string {
  const errors = detailFieldErrors(data);
  for (const key of DETAIL_FIELD_ORDER) {
    if (errors[key]) return errors[key]!;
  }
  return '';
}

export function freshState(): AppState {
  return { packages: clone(CATALOG), custom: clone(CUSTOM), bookings: [], blocks: [], daily: {} };
}
