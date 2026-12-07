import type { QuoteLine } from '../domain/booking';

export type StockKind = 'equipment' | 'consumable';
export type Quantity = { sku: string; quantity: number };
export type Source = { key: string; quantity: number };
export const STOCK_CONDITIONS = ['damaged', 'repair', 'retired'] as const;
export type StockCondition = Record<(typeof STOCK_CONDITIONS)[number], number>;
export type StockItem = { purchasePlace?: string; purchasePrice?: number; purchaseDate?: string; storageLocation?: string; packageIds?: string[]; sku: string; name: string; kind: StockKind; quantity: number; low: number; lowStockAlerts?: boolean; archived?: boolean; imageUrl?: string; customerImageEdited?: boolean; inventoryPhotos?: string[]; conditionCounts?: StockCondition; conditionRemark?: string; workbook?: { category: string; listed: string; condition: string; notes: string; codes?: string[] } };
export type Schedule = { eventTime: string; delivery: string; collection: string };
export type Reservation = {
  bookingId: string;
  from: number;
  until: number;
  turnaround: number;
  items: Quantity[];
  phase: 'reserved' | 'packed' | 'delivered' | 'collected' | 'returned' | 'released';
  inspection?: Inspection[];
};
export type Inspection = Quantity & { damaged: number; missing: number };
export type InvoiceEntry = {
  id: string;
  type: 'payment' | 'credit' | 'refund' | 'void';
  amount: number;
  method?: string;
  reference: string;
  paymentId?: string;
  actor: string;
  at: string;
};
export type Invoice = {
  number: string;
  bookingId: string;
  currency: 'QAR';
  issued: string;
  due: string;
  customer: { name: string; email: string; tel: string; address: string };
  date: string;
  time: string;
  packageName: string;
  selections: string[];
  lines: QuoteLine[];
  total: number;
  entries: InvoiceEntry[];
};
export type StockMovement = {
  sku: string;
  quantity: number;
  reason: string;
  actor: string;
  at: string;
  bookingId?: string;
};
export type Exception = {
  id: string;
  bookingId: string;
  sku: string;
  quantity: number;
  kind: 'damaged' | 'missing';
  resolved?: string;
  resolution?: string;
};
export type Activity = { id: string; actor: string; at: string; text: string; bookingId?: string };
export type Operations = {
  catalogSeeded?: boolean;
  workbookInventoryV2?: boolean;
  workbookUsage?: { sku: string; date: string; event: string; units: number }[];
  stock: StockItem[];
  recipes: Record<string, Quantity[]>;
  reservations: Reservation[];
  invoices: Invoice[];
  movements: StockMovement[];
  exceptions: Exception[];
  activity: Activity[];
  commands: Record<string, string>;
  setup: number;
  turnaround: number;
  nextInvoice: number;
};

export function emptyOperations(): Operations {
  return {
    stock: [], recipes: {}, reservations: [], invoices: [], movements: [], exceptions: [],
    activity: [], commands: {}, setup: 0, turnaround: 0, nextInvoice: 1,
  };
}

export function invoiceBalance(invoice: Invoice, today: string) {
  let paid = 0;
  let credited = 0;
  let voided = false;
  for (const entry of invoice.entries) {
    if (entry.type === 'payment') paid += entry.amount;
    if (entry.type === 'refund') paid -= entry.amount;
    if (entry.type === 'credit') credited += entry.amount;
    if (entry.type === 'void') voided = true;
  }
  const balance = voided ? 0 : Math.max(0, invoice.total - credited - paid);
  const overdue = balance > 0 && invoice.due < today;
  const refundDue = voided ? 0 : Math.max(0, paid - (invoice.total - credited));
  const status = voided ? 'Void' : refundDue > 0 ? 'Refund due' : overdue ? 'Overdue' : balance === 0 ? 'Settled' : paid > 0 ? 'Part paid' : 'Unpaid';
  return { paid, credited, balance, refundDue, status, voided, overdue };
}

export function money(amount: number): string {
  return new Intl.NumberFormat('en-QA', { style: 'currency', currency: 'QAR' }).format(amount / 100);
}

export function hasLowStockAlert(item: StockItem, available: number): boolean {
  return !item.archived && (item.lowStockAlerts ?? item.kind === 'consumable') && available <= item.low;
}
