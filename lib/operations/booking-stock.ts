import type { Operations, Quantity, Source, StockCondition } from './model';
import { availableStock } from './stock';

/** Non-PII warehouse snapshot for customer booking availability. */
export type PublicWarehouse = {
  stock: Array<{ sku: string; name: string; kind: 'equipment' | 'consumable'; quantity: number; archived?: boolean; conditionCounts?: StockCondition }>;
  recipes: Record<string, Quantity[]>;
  holds: Array<{
    bookingId: string;
    from: number;
    until: number;
    phase: string;
    items: Quantity[];
    inspection?: Array<Quantity & { damaged: number; missing: number }>;
  }>;
  exceptions: Array<{ sku: string; quantity: number; resolved?: string }>;
  setup: number;
  turnaround: number;
  /** Soft holds: pending bookings without a live reservation, keyed by event date. */
  pending: Array<{ bookingId: string; date: string; items: Quantity[] }>;
};

export function toPublicWarehouse(ops: Operations | undefined, bookings: Array<{
  id: string;
  date: string;
  status: string;
  packageId?: string;
  inventorySources?: Source[];
}>): PublicWarehouse | undefined {
  if (!ops?.catalogSeeded) return undefined;
  const active = new Set(
    ops.reservations.filter((hold) => hold.phase !== 'released').map((hold) => hold.bookingId),
  );
  const pending: PublicWarehouse['pending'] = [];
  for (const booking of bookings) {
    if (booking.status === 'Cancelled' || active.has(booking.id) || !booking.inventorySources?.length) continue;
    const sources: Source[] = [
      ...(booking.packageId ? [{ key: `package:${booking.packageId}`, quantity: 1 }] : []),
      ...booking.inventorySources,
    ];
    const demand = expandSources(ops.recipes, sources);
    if (demand.length) pending.push({ bookingId: booking.id, date: booking.date, items: demand });
  }
  return {
    stock: ops.stock.map(({ sku, name, kind, quantity, archived, conditionCounts }) => ({ sku, name, kind, quantity, archived, conditionCounts })),
    recipes: structuredClone(ops.recipes),
    holds: ops.reservations
      .filter((hold) => hold.phase !== 'released')
      .map(({ bookingId, from, until, phase, items, inspection }) => ({
        bookingId, from, until, phase, items: structuredClone(items), inspection: inspection ? structuredClone(inspection) : undefined,
      })),
    exceptions: ops.exceptions.map(({ sku, quantity, resolved }) => ({ sku, quantity, resolved })),
    setup: ops.setup,
    turnaround: ops.turnaround,
    pending,
  };
}

export function expandSources(recipes: Record<string, Quantity[]>, sources: Source[]): Quantity[] {
  const totals = new Map<string, number>();
  for (const source of sources) {
    const recipe = recipes[source.key];
    if (!recipe) continue; // untracked (empty recipe or missing) does not consume warehouse stock
    for (const row of recipe) {
      totals.set(row.sku, (totals.get(row.sku) ?? 0) + row.quantity * source.quantity);
    }
  }
  return [...totals].map(([sku, quantity]) => ({ sku, quantity }));
}

export function eventDayWindow(date: string, setupMinutes: number, turnaroundMinutes: number): [number, number] {
  const start = Date.parse(`${date}T00:00:00+03:00`);
  const end = Date.parse(`${date}T23:59:00+03:00`) + 60_000;
  return [start - setupMinutes * 60_000, end + turnaroundMinutes * 60_000];
}

export function warehouseItemArchived(warehouse: PublicWarehouse | undefined, name: string): boolean {
  if (!warehouse) return false;
  const recipe = warehouse.recipes['item:' + name];
  if (recipe?.length) return recipe.some(part => warehouse.stock.some(item => item.archived && item.sku === part.sku));
  const matching = warehouse.stock.filter(item => item.name === name);
  return matching.length > 0 && matching.every(item => item.archived);
}

/** True when every demanded SKU has enough free warehouse quantity for the event date. */
export function warehouseCovers(
  warehouse: PublicWarehouse,
  sources: Source[],
  date: string,
  now = Date.now(),
  exceptBookingId?: string,
): boolean {
  const needed = expandSources(warehouse.recipes, sources);
  if (!needed.length) return true;
  const [from, until] = eventDayWindow(date, warehouse.setup, warehouse.turnaround);
  const ops = warehouseAsOperations(warehouse);
  for (const row of needed) {
    const stock = ops.stock.find((item) => item.sku === row.sku);
    if (!stock || stock.archived) return false;
    let free = availableStock(ops, stock, from, until, now, exceptBookingId);
    for (const soft of warehouse.pending) {
      if (soft.bookingId === exceptBookingId) continue;
      const [softFrom, softUntil] = eventDayWindow(soft.date, warehouse.setup, warehouse.turnaround);
      if (softFrom >= until || softUntil <= from) continue;
      free -= soft.items.find((item) => item.sku === row.sku)?.quantity ?? 0;
    }
    if (free < row.quantity) return false;
  }
  return true;
}

function warehouseAsOperations(warehouse: PublicWarehouse): Operations {
  return {
    stock: warehouse.stock.map((item) => ({ ...item, low: 0 })),
    recipes: warehouse.recipes,
    reservations: warehouse.holds.map((hold) => ({
      bookingId: hold.bookingId,
      from: hold.from,
      until: hold.until,
      turnaround: warehouse.turnaround,
      phase: hold.phase as Operations['reservations'][number]['phase'],
      items: hold.items,
      inspection: hold.inspection,
    })),
    exceptions: warehouse.exceptions.map((issue, index) => ({
      id: `public-${index}`,
      bookingId: '',
      sku: issue.sku,
      quantity: issue.quantity,
      kind: 'damaged' as const,
      resolved: issue.resolved,
    })),
    invoices: [],
    movements: [],
    activity: [],
    commands: {},
    setup: warehouse.setup,
    turnaround: warehouse.turnaround,
    nextInvoice: 1,
    catalogSeeded: true,
  };
}
