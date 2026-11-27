export type ID = string;

export type CurrencyCode = "USD" | "EUR" | "GBP" | "CAD" | "AUD";

export type JobStatus =
  | "inquiry"
  | "quoted"
  | "approved"
  | "in_production"
  | "finishing"
  | "ready"
  | "delivered"
  | "invoiced"
  | "paid"
  | "on_hold"
  | "cancelled";

export type QuoteStatus = "draft" | "sent" | "accepted" | "declined" | "expired" | "superseded";

export type InvoiceStatus = "draft" | "sent" | "partial" | "paid" | "overdue" | "void";

export type MaterialUnit =
  | "each"
  | "board_ft"
  | "sq_ft"
  | "linear_ft"
  | "sheet"
  | "yard"
  | "lb"
  | "oz"
  | "gallon"
  | "liter"
  | "hour"
  | "set";

export type MaterialCategory =
  | "hardwood"
  | "softwood"
  | "plywood"
  | "hardware"
  | "finish"
  | "adhesive"
  | "abrasive"
  | "upholstery"
  | "metal"
  | "glass"
  | "consumable"
  | "packaging"
  | "other";

export type ExpenseCategory =
  | "materials"
  | "tools"
  | "shop_rent"
  | "utilities"
  | "shipping"
  | "marketing"
  | "insurance"
  | "subcontract"
  | "software"
  | "travel"
  | "other";

export type ActivityKind =
  | "created"
  | "updated"
  | "status_change"
  | "note"
  | "payment"
  | "material_use"
  | "time_logged"
  | "quote_sent"
  | "invoice_sent";

export interface Money {
  amountCents: number;
  currency: CurrencyCode;
}

export interface Address {
  line1: string;
  line2?: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
}

export interface StudioSettings {
  id: ID;
  name: string;
  tagline: string;
  email: string;
  phone: string;
  website: string;
  address: Address;
  currency: CurrencyCode;
  taxRateBps: number;
  defaultLaborRateCents: number;
  defaultMarkupBps: number;
  quoteValidityDays: number;
  invoiceDueDays: number;
  shopHoursPerDay: number;
  weekStartsOn: 0 | 1;
  logoInitials: string;
  createdAt: string;
  updatedAt: string;
}

export interface Client {
  id: ID;
  displayName: string;
  company?: string;
  email: string;
  phone: string;
  billingAddress: Address;
  shippingAddress?: Address;
  notes: string;
  tags: string[];
  preferredContact: "email" | "phone" | "either";
  creditLimitCents: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Supplier {
  id: ID;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  website: string;
  address: Address;
  leadTimeDays: number;
  paymentTermsDays: number;
  notes: string;
  categories: MaterialCategory[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Material {
  id: ID;
  sku: string;
  name: string;
  description: string;
  category: MaterialCategory;
  unit: MaterialUnit;
  supplierId?: ID;
  unitCostCents: number;
  sellPriceCents: number;
  reorderPoint: number;
  reorderQty: number;
  onHand: number;
  reserved: number;
  location: string;
  species?: string;
  thicknessIn?: number;
  widthIn?: number;
  lengthIn?: number;
  finishType?: string;
  isActive: boolean;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface JobStage {
  id: ID;
  name: string;
  sortOrder: number;
  estimatedHours: number;
  actualHours: number;
  status: "pending" | "active" | "done" | "skipped";
  notes: string;
}

export interface BomLine {
  id: ID;
  materialId: ID;
  quantity: number;
  wasteFactorBps: number;
  notes: string;
  unitCostSnapshotCents: number;
}

export interface Job {
  id: ID;
  number: string;
  title: string;
  clientId: ID;
  status: JobStatus;
  description: string;
  dueDate: string;
  startDate?: string;
  deliveredAt?: string;
  priority: 1 | 2 | 3 | 4 | 5;
  estimatedHours: number;
  laborRateCents: number;
  markupBps: number;
  stages: JobStage[];
  bom: BomLine[];
  tags: string[];
  quoteId?: ID;
  invoiceId?: ID;
  location: string;
  createdAt: string;
  updatedAt: string;
}

export interface QuoteLine {
  id: ID;
  kind: "labor" | "material" | "other";
  description: string;
  quantity: number;
  unitPriceCents: number;
  materialId?: ID;
}

export interface Quote {
  id: ID;
  number: string;
  clientId: ID;
  jobId?: ID;
  status: QuoteStatus;
  title: string;
  intro: string;
  lines: QuoteLine[];
  discountBps: number;
  taxRateBps: number;
  validUntil: string;
  sentAt?: string;
  acceptedAt?: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceLine {
  id: ID;
  description: string;
  quantity: number;
  unitPriceCents: number;
  kind: "labor" | "material" | "deposit" | "other";
}

export interface Invoice {
  id: ID;
  number: string;
  clientId: ID;
  jobId?: ID;
  quoteId?: ID;
  status: InvoiceStatus;
  title: string;
  lines: InvoiceLine[];
  taxRateBps: number;
  issuedAt: string;
  dueAt: string;
  paidAt?: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Payment {
  id: ID;
  invoiceId: ID;
  clientId: ID;
  amountCents: number;
  method: "card" | "bank" | "cash" | "check" | "other";
  receivedAt: string;
  reference: string;
  notes: string;
  createdAt: string;
}

export interface TimeEntry {
  id: ID;
  jobId: ID;
  stageId?: ID;
  workerName: string;
  startedAt: string;
  endedAt?: string;
  minutes: number;
  billable: boolean;
  hourlyRateCents: number;
  notes: string;
  createdAt: string;
}

export interface Expense {
  id: ID;
  category: ExpenseCategory;
  vendor: string;
  description: string;
  amountCents: number;
  incurredAt: string;
  jobId?: ID;
  supplierId?: ID;
  reimbursable: boolean;
  notes: string;
  createdAt: string;
}

export interface PurchaseOrderLine {
  id: ID;
  materialId: ID;
  quantity: number;
  unitCostCents: number;
}

export interface PurchaseOrder {
  id: ID;
  number: string;
  supplierId: ID;
  status: "draft" | "ordered" | "partial" | "received" | "cancelled";
  lines: PurchaseOrderLine[];
  orderedAt?: string;
  expectedAt?: string;
  receivedAt?: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityEvent {
  id: ID;
  kind: ActivityKind;
  entityType: "client" | "job" | "quote" | "invoice" | "material" | "payment" | "time" | "expense";
  entityId: ID;
  summary: string;
  detail?: string;
  at: string;
}

export interface AppState {
  version: number;
  settings: StudioSettings;
  clients: Client[];
  suppliers: Supplier[];
  materials: Material[];
  jobs: Job[];
  quotes: Quote[];
  invoices: Invoice[];
  payments: Payment[];
  timeEntries: TimeEntry[];
  expenses: Expense[];
  purchaseOrders: PurchaseOrder[];
  activity: ActivityEvent[];
}

export type EntityMap = {
  clients: Client;
  suppliers: Supplier;
  materials: Material;
  jobs: Job;
  quotes: Quote;
  invoices: Invoice;
  payments: Payment;
  timeEntries: TimeEntry;
  expenses: Expense;
  purchaseOrders: PurchaseOrder;
};
