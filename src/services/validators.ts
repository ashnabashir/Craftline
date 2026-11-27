import { z } from "zod";
import type {
  Client,
  Expense,
  Invoice,
  Job,
  Material,
  PurchaseOrder,
  Quote,
  StudioSettings,
  Supplier,
  TimeEntry,
} from "@/domain/types";
import {
  MAX_DISCOUNT_BPS,
  MAX_MARKUP_BPS,
  MAX_PRIORITY,
  MAX_TAX_RATE_BPS,
  MIN_PRIORITY,
} from "@/domain/constants";

export type ParseSuccess<T> = { ok: true; data: T };
export type ParseFailure = {
  ok: false;
  errors: Array<{ path: string; message: string }>;
};
export type ParseResult<T> = ParseSuccess<T> | ParseFailure;

const currencySchema = z.enum(["USD", "EUR", "GBP", "CAD", "AUD"]);

const addressSchema = z.object({
  line1: z.string().trim().min(1, "Address line 1 is required").max(120),
  line2: z.string().trim().max(120).optional(),
  city: z.string().trim().min(1, "City is required").max(80),
  region: z.string().trim().min(1, "Region is required").max(80),
  postalCode: z.string().trim().min(1, "Postal code is required").max(20),
  country: z.string().trim().min(2, "Country is required").max(56),
});

const jobStatusSchema = z.enum([
  "inquiry",
  "quoted",
  "approved",
  "in_production",
  "finishing",
  "ready",
  "delivered",
  "invoiced",
  "paid",
  "on_hold",
  "cancelled",
]);

const quoteStatusSchema = z.enum([
  "draft",
  "sent",
  "accepted",
  "declined",
  "expired",
  "superseded",
]);

const invoiceStatusSchema = z.enum([
  "draft",
  "sent",
  "partial",
  "paid",
  "overdue",
  "void",
]);

const materialUnitSchema = z.enum([
  "each",
  "board_ft",
  "sq_ft",
  "linear_ft",
  "sheet",
  "yard",
  "lb",
  "oz",
  "gallon",
  "liter",
  "hour",
  "set",
]);

const materialCategorySchema = z.enum([
  "hardwood",
  "softwood",
  "plywood",
  "hardware",
  "finish",
  "adhesive",
  "abrasive",
  "upholstery",
  "metal",
  "glass",
  "consumable",
  "packaging",
  "other",
]);

const expenseCategorySchema = z.enum([
  "materials",
  "tools",
  "shop_rent",
  "utilities",
  "shipping",
  "marketing",
  "insurance",
  "subcontract",
  "software",
  "travel",
  "other",
]);

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD date");

const isoDateTimeSchema = z.string().min(10, "Timestamp required");

const nonNegInt = z.number().int().min(0);
const nonNegNumber = z.number().min(0);
const bpsSchema = (max: number) => z.number().int().min(0).max(max);
const tagsSchema = z.array(z.string().trim().min(1).max(40)).max(30);

const jobStageSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(80),
  sortOrder: z.number().int().min(0),
  estimatedHours: nonNegNumber,
  actualHours: nonNegNumber.optional(),
  status: z.enum(["pending", "active", "done", "skipped"]).optional(),
  notes: z.string().max(2000).optional(),
});

const bomLineSchema = z.object({
  id: z.string().min(1).optional(),
  materialId: z.string().min(1, "Material is required"),
  quantity: z.number().positive("Quantity must be positive"),
  wasteFactorBps: bpsSchema(10_000).optional(),
  notes: z.string().max(500).optional(),
  unitCostSnapshotCents: nonNegInt.optional(),
});

const quoteLineSchema = z.object({
  id: z.string().min(1).optional(),
  kind: z.enum(["labor", "material", "other"]),
  description: z.string().trim().min(1).max(240),
  quantity: z.number().positive(),
  unitPriceCents: z.number().int(),
  materialId: z.string().min(1).optional(),
});

const invoiceLineSchema = z.object({
  id: z.string().min(1).optional(),
  description: z.string().trim().min(1).max(240),
  quantity: nonNegNumber,
  unitPriceCents: z.number().int(),
  kind: z.enum(["labor", "material", "deposit", "other"]),
});

const poLineSchema = z.object({
  id: z.string().min(1).optional(),
  materialId: z.string().min(1),
  quantity: z.number().positive(),
  unitCostCents: nonNegInt,
});

export const clientCreateSchema = z.object({
  displayName: z.string().trim().min(1, "Name is required").max(120),
  company: z.string().trim().max(120).optional(),
  email: z.email("Valid email required"),
  phone: z.string().trim().min(3).max(40),
  billingAddress: addressSchema,
  shippingAddress: addressSchema.optional(),
  notes: z.string().max(5000).optional().default(""),
  tags: tagsSchema.optional().default([]),
  preferredContact: z.enum(["email", "phone", "either"]).default("email"),
  creditLimitCents: nonNegInt.default(0),
  isActive: z.boolean().default(true),
});

export const clientUpdateSchema = clientCreateSchema.partial().extend({
  id: z.string().min(1),
});

export const jobCreateSchema = z.object({
  title: z.string().trim().min(1).max(160),
  clientId: z.string().min(1, "Client is required"),
  status: jobStatusSchema.default("inquiry"),
  description: z.string().max(8000).optional().default(""),
  dueDate: isoDateSchema,
  startDate: isoDateSchema.optional(),
  priority: z.number().int().min(MIN_PRIORITY).max(MAX_PRIORITY).default(3),
  estimatedHours: nonNegNumber.default(0),
  laborRateCents: nonNegInt,
  markupBps: bpsSchema(MAX_MARKUP_BPS).default(2500),
  stages: z.array(jobStageSchema).optional().default([]),
  bom: z.array(bomLineSchema).optional().default([]),
  tags: tagsSchema.optional().default([]),
  location: z.string().trim().min(1).max(80),
  number: z.string().trim().min(1).max(40).optional(),
  quoteId: z.string().min(1).optional(),
  invoiceId: z.string().min(1).optional(),
});

export const jobUpdateSchema = jobCreateSchema.partial().extend({
  id: z.string().min(1),
  deliveredAt: isoDateTimeSchema.optional(),
});

export const materialCreateSchema = z.object({
  sku: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(160),
  description: z.string().max(4000).optional().default(""),
  category: materialCategorySchema,
  unit: materialUnitSchema,
  supplierId: z.string().min(1).optional(),
  unitCostCents: nonNegInt,
  sellPriceCents: nonNegInt,
  reorderPoint: nonNegNumber.default(0),
  reorderQty: nonNegNumber.default(0),
  onHand: nonNegNumber.default(0),
  reserved: nonNegNumber.default(0),
  location: z.string().trim().min(1).max(80),
  species: z.string().trim().max(80).optional(),
  thicknessIn: nonNegNumber.optional(),
  widthIn: nonNegNumber.optional(),
  lengthIn: nonNegNumber.optional(),
  finishType: z.string().trim().max(80).optional(),
  isActive: z.boolean().default(true),
  tags: tagsSchema.optional().default([]),
});

export const materialUpdateSchema = materialCreateSchema.partial().extend({
  id: z.string().min(1),
});

export const quoteCreateSchema = z.object({
  clientId: z.string().min(1),
  jobId: z.string().min(1).optional(),
  status: quoteStatusSchema.default("draft"),
  title: z.string().trim().min(1).max(160),
  intro: z.string().max(4000).optional().default(""),
  lines: z.array(quoteLineSchema).min(1, "Add at least one line"),
  discountBps: bpsSchema(MAX_DISCOUNT_BPS).default(0),
  taxRateBps: bpsSchema(MAX_TAX_RATE_BPS),
  validUntil: isoDateSchema,
  notes: z.string().max(4000).optional().default(""),
  number: z.string().trim().min(1).max(40).optional(),
});

export const quoteUpdateSchema = quoteCreateSchema.partial().extend({
  id: z.string().min(1),
  sentAt: isoDateTimeSchema.optional(),
  acceptedAt: isoDateTimeSchema.optional(),
});

export const invoiceCreateSchema = z.object({
  clientId: z.string().min(1),
  jobId: z.string().min(1).optional(),
  quoteId: z.string().min(1).optional(),
  status: invoiceStatusSchema.default("draft"),
  title: z.string().trim().min(1).max(160),
  lines: z.array(invoiceLineSchema).min(1, "Add at least one line"),
  taxRateBps: bpsSchema(MAX_TAX_RATE_BPS),
  issuedAt: isoDateSchema,
  dueAt: isoDateSchema,
  notes: z.string().max(4000).optional().default(""),
  number: z.string().trim().min(1).max(40).optional(),
});

export const invoiceUpdateSchema = invoiceCreateSchema.partial().extend({
  id: z.string().min(1),
  paidAt: isoDateTimeSchema.optional(),
});

export const timeEntryCreateSchema = z
  .object({
    jobId: z.string().min(1),
    stageId: z.string().min(1).optional(),
    workerName: z.string().trim().min(1).max(80),
    startedAt: isoDateTimeSchema,
    endedAt: isoDateTimeSchema.optional(),
    minutes: z.number().int().positive().optional(),
    billable: z.boolean().default(true),
    hourlyRateCents: nonNegInt,
    notes: z.string().max(2000).optional().default(""),
  })
  .superRefine((val, ctx) => {
    if (val.minutes == null && !val.endedAt) {
      ctx.addIssue({
        code: "custom",
        message: "Provide minutes or an end time",
        path: ["minutes"],
      });
    }
    if (val.endedAt && val.endedAt < val.startedAt) {
      ctx.addIssue({
        code: "custom",
        message: "End time must be after start time",
        path: ["endedAt"],
      });
    }
  });

export const timeEntryUpdateSchema = z
  .object({
    id: z.string().min(1),
    jobId: z.string().min(1).optional(),
    stageId: z.string().min(1).optional(),
    workerName: z.string().trim().min(1).max(80).optional(),
    startedAt: isoDateTimeSchema.optional(),
    endedAt: isoDateTimeSchema.optional(),
    minutes: z.number().int().positive().optional(),
    billable: z.boolean().optional(),
    hourlyRateCents: nonNegInt.optional(),
    notes: z.string().max(2000).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.startedAt && val.endedAt && val.endedAt < val.startedAt) {
      ctx.addIssue({
        code: "custom",
        message: "End time must be after start time",
        path: ["endedAt"],
      });
    }
  });

export const expenseCreateSchema = z.object({
  category: expenseCategorySchema,
  vendor: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(240),
  amountCents: z.number().int().positive(),
  incurredAt: isoDateSchema,
  jobId: z.string().min(1).optional(),
  supplierId: z.string().min(1).optional(),
  reimbursable: z.boolean().default(false),
  notes: z.string().max(2000).optional().default(""),
});

export const expenseUpdateSchema = expenseCreateSchema.partial().extend({
  id: z.string().min(1),
});

export const supplierCreateSchema = z.object({
  name: z.string().trim().min(1).max(160),
  contactName: z.string().trim().min(1).max(120),
  email: z.email(),
  phone: z.string().trim().min(3).max(40),
  website: z.string().trim().max(200).optional().default(""),
  address: addressSchema,
  leadTimeDays: nonNegInt.default(7),
  paymentTermsDays: nonNegInt.default(30),
  notes: z.string().max(4000).optional().default(""),
  categories: z.array(materialCategorySchema).default([]),
  isActive: z.boolean().default(true),
});

export const supplierUpdateSchema = supplierCreateSchema.partial().extend({
  id: z.string().min(1),
});

export const purchaseOrderCreateSchema = z.object({
  supplierId: z.string().min(1),
  status: z
    .enum(["draft", "ordered", "partial", "received", "cancelled"])
    .default("draft"),
  lines: z.array(poLineSchema).min(1, "Add at least one line"),
  orderedAt: isoDateSchema.optional(),
  expectedAt: isoDateSchema.optional(),
  notes: z.string().max(4000).optional().default(""),
  number: z.string().trim().min(1).max(40).optional(),
});

export const purchaseOrderUpdateSchema = purchaseOrderCreateSchema
  .partial()
  .extend({
    id: z.string().min(1),
    receivedAt: isoDateSchema.optional(),
  });

export const studioSettingsUpdateSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(120),
  tagline: z.string().trim().max(200),
  email: z.email(),
  phone: z.string().trim().min(3).max(40),
  website: z.string().trim().max(200),
  address: addressSchema,
  currency: currencySchema,
  taxRateBps: bpsSchema(MAX_TAX_RATE_BPS),
  defaultLaborRateCents: nonNegInt,
  defaultMarkupBps: bpsSchema(MAX_MARKUP_BPS),
  quoteValidityDays: z.number().int().min(1).max(365),
  invoiceDueDays: z.number().int().min(0).max(365),
  shopHoursPerDay: z.number().min(1).max(24),
  weekStartsOn: z.union([z.literal(0), z.literal(1)]),
  logoInitials: z.string().trim().min(1).max(4),
});

export const paymentCreateSchema = z.object({
  invoiceId: z.string().min(1),
  clientId: z.string().min(1),
  amountCents: z.number().int().positive(),
  method: z.enum(["card", "bank", "cash", "check", "other"]),
  receivedAt: isoDateSchema,
  reference: z.string().max(120).optional().default(""),
  notes: z.string().max(2000).optional().default(""),
});

function formatZodError(error: z.ZodError): ParseFailure["errors"] {
  return error.issues.map((issue) => ({
    path: issue.path.length ? issue.path.join(".") : "(root)",
    message: issue.message,
  }));
}

export function parseWithSchema<T>(
  schema: z.ZodType<T>,
  input: unknown
): ParseResult<T> {
  const result = schema.safeParse(input);
  if (result.success) return { ok: true, data: result.data };
  return { ok: false, errors: formatZodError(result.error) };
}

export function parseClientCreate(input: unknown): ParseResult<z.infer<typeof clientCreateSchema>> {
  return parseWithSchema(clientCreateSchema, input);
}

export function parseClientUpdate(input: unknown): ParseResult<z.infer<typeof clientUpdateSchema>> {
  return parseWithSchema(clientUpdateSchema, input);
}

export function parseJobCreate(input: unknown): ParseResult<z.infer<typeof jobCreateSchema>> {
  return parseWithSchema(jobCreateSchema, input);
}

export function parseJobUpdate(input: unknown): ParseResult<z.infer<typeof jobUpdateSchema>> {
  return parseWithSchema(jobUpdateSchema, input);
}

export function parseMaterialCreate(
  input: unknown
): ParseResult<z.infer<typeof materialCreateSchema>> {
  return parseWithSchema(materialCreateSchema, input);
}

export function parseMaterialUpdate(
  input: unknown
): ParseResult<z.infer<typeof materialUpdateSchema>> {
  return parseWithSchema(materialUpdateSchema, input);
}

export function parseQuoteCreate(input: unknown): ParseResult<z.infer<typeof quoteCreateSchema>> {
  return parseWithSchema(quoteCreateSchema, input);
}

export function parseQuoteUpdate(input: unknown): ParseResult<z.infer<typeof quoteUpdateSchema>> {
  return parseWithSchema(quoteUpdateSchema, input);
}

export function parseInvoiceCreate(
  input: unknown
): ParseResult<z.infer<typeof invoiceCreateSchema>> {
  return parseWithSchema(invoiceCreateSchema, input);
}

export function parseInvoiceUpdate(
  input: unknown
): ParseResult<z.infer<typeof invoiceUpdateSchema>> {
  return parseWithSchema(invoiceUpdateSchema, input);
}

export function parseTimeEntryCreate(
  input: unknown
): ParseResult<z.infer<typeof timeEntryCreateSchema>> {
  return parseWithSchema(timeEntryCreateSchema, input);
}

export function parseTimeEntryUpdate(
  input: unknown
): ParseResult<z.infer<typeof timeEntryUpdateSchema>> {
  return parseWithSchema(timeEntryUpdateSchema, input);
}

export function parseExpenseCreate(
  input: unknown
): ParseResult<z.infer<typeof expenseCreateSchema>> {
  return parseWithSchema(expenseCreateSchema, input);
}

export function parseExpenseUpdate(
  input: unknown
): ParseResult<z.infer<typeof expenseUpdateSchema>> {
  return parseWithSchema(expenseUpdateSchema, input);
}

export function parseSupplierCreate(
  input: unknown
): ParseResult<z.infer<typeof supplierCreateSchema>> {
  return parseWithSchema(supplierCreateSchema, input);
}

export function parseSupplierUpdate(
  input: unknown
): ParseResult<z.infer<typeof supplierUpdateSchema>> {
  return parseWithSchema(supplierUpdateSchema, input);
}

export function parsePurchaseOrderCreate(
  input: unknown
): ParseResult<z.infer<typeof purchaseOrderCreateSchema>> {
  return parseWithSchema(purchaseOrderCreateSchema, input);
}

export function parsePurchaseOrderUpdate(
  input: unknown
): ParseResult<z.infer<typeof purchaseOrderUpdateSchema>> {
  return parseWithSchema(purchaseOrderUpdateSchema, input);
}

export function parseStudioSettingsUpdate(
  input: unknown
): ParseResult<z.infer<typeof studioSettingsUpdateSchema>> {
  return parseWithSchema(studioSettingsUpdateSchema, input);
}

export function parsePaymentCreate(
  input: unknown
): ParseResult<z.infer<typeof paymentCreateSchema>> {
  return parseWithSchema(paymentCreateSchema, input);
}

export function firstErrorMessage(result: ParseFailure): string {
  return result.errors[0]?.message ?? "Validation failed";
}

export function errorsByPath(
  result: ParseFailure
): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  for (const err of result.errors) {
    if (!map[err.path]) map[err.path] = [];
    map[err.path].push(err.message);
  }
  return map;
}

export function assertOk<T>(result: ParseResult<T>): T {
  if (!result.ok) {
    throw new Error(firstErrorMessage(result));
  }
  return result.data;
}

export function validateDueAfterIssued(
  issuedAt: string,
  dueAt: string
): ParseResult<{ issuedAt: string; dueAt: string }> {
  if (dueAt < issuedAt) {
    return {
      ok: false,
      errors: [{ path: "dueAt", message: "Due date must be on or after issue date" }],
    };
  }
  return { ok: true, data: { issuedAt, dueAt } };
}

export function validateReservedNotAboveOnHand(
  onHand: number,
  reserved: number
): ParseResult<{ onHand: number; reserved: number }> {
  if (reserved > onHand) {
    return {
      ok: false,
      errors: [
        {
          path: "reserved",
          message: "Reserved quantity cannot exceed on-hand",
        },
      ],
    };
  }
  return { ok: true, data: { onHand, reserved } };
}

export function validateJobBomMaterialsExist(
  bom: Array<{ materialId: string }>,
  materialIds: Set<string> | string[]
): ParseResult<true> {
  const set = materialIds instanceof Set ? materialIds : new Set(materialIds);
  const missing = bom
    .map((l) => l.materialId)
    .filter((id) => !set.has(id));
  if (missing.length) {
    return {
      ok: false,
      errors: missing.map((id) => ({
        path: "bom",
        message: `Unknown material ${id}`,
      })),
    };
  }
  return { ok: true, data: true };
}

export function validateClientEmailUnique(
  email: string,
  clients: Array<Pick<Client, "id" | "email">>,
  excludeId?: string
): ParseResult<true> {
  const needle = email.trim().toLowerCase();
  const clash = clients.find(
    (c) => c.email.trim().toLowerCase() === needle && c.id !== excludeId
  );
  if (clash) {
    return {
      ok: false,
      errors: [{ path: "email", message: "Another client already uses this email" }],
    };
  }
  return { ok: true, data: true };
}

export function validateSkuUnique(
  sku: string,
  materials: Array<Pick<Material, "id" | "sku">>,
  excludeId?: string
): ParseResult<true> {
  const needle = sku.trim().toLowerCase();
  const clash = materials.find(
    (m) => m.sku.trim().toLowerCase() === needle && m.id !== excludeId
  );
  if (clash) {
    return {
      ok: false,
      errors: [{ path: "sku", message: "SKU must be unique" }],
    };
  }
  return { ok: true, data: true };
}

export function validateQuoteLinesHavePrices(
  lines: Array<{ unitPriceCents: number; quantity: number }>
): ParseResult<true> {
  const bad = lines.filter((l) => l.quantity <= 0);
  if (bad.length) {
    return {
      ok: false,
      errors: [{ path: "lines", message: "All quote lines need positive quantity" }],
    };
  }
  return { ok: true, data: true };
}

export type ClientCreateInput = z.infer<typeof clientCreateSchema>;
export type ClientUpdateInput = z.infer<typeof clientUpdateSchema>;
export type JobCreateInput = z.infer<typeof jobCreateSchema>;
export type JobUpdateInput = z.infer<typeof jobUpdateSchema>;
export type MaterialCreateInput = z.infer<typeof materialCreateSchema>;
export type MaterialUpdateInput = z.infer<typeof materialUpdateSchema>;
export type QuoteCreateInput = z.infer<typeof quoteCreateSchema>;
export type QuoteUpdateInput = z.infer<typeof quoteUpdateSchema>;
export type InvoiceCreateInput = z.infer<typeof invoiceCreateSchema>;
export type InvoiceUpdateInput = z.infer<typeof invoiceUpdateSchema>;
export type TimeEntryCreateInput = z.infer<typeof timeEntryCreateSchema>;
export type TimeEntryUpdateInput = z.infer<typeof timeEntryUpdateSchema>;
export type ExpenseCreateInput = z.infer<typeof expenseCreateSchema>;
export type ExpenseUpdateInput = z.infer<typeof expenseUpdateSchema>;
export type SupplierCreateInput = z.infer<typeof supplierCreateSchema>;
export type SupplierUpdateInput = z.infer<typeof supplierUpdateSchema>;
export type PurchaseOrderCreateInput = z.infer<typeof purchaseOrderCreateSchema>;
export type PurchaseOrderUpdateInput = z.infer<typeof purchaseOrderUpdateSchema>;
export type StudioSettingsUpdateInput = z.infer<typeof studioSettingsUpdateSchema>;
export type PaymentCreateInput = z.infer<typeof paymentCreateSchema>;

/** Narrow helpers for entity-shaped patches used by stores */
export type EntityCreateMap = {
  client: ClientCreateInput;
  job: JobCreateInput;
  material: MaterialCreateInput;
  quote: QuoteCreateInput;
  invoice: InvoiceCreateInput;
  timeEntry: TimeEntryCreateInput;
  expense: ExpenseCreateInput;
  supplier: SupplierCreateInput;
  purchaseOrder: PurchaseOrderCreateInput;
};

export type EntityUpdateMap = {
  client: ClientUpdateInput;
  job: JobUpdateInput;
  material: MaterialUpdateInput;
  quote: QuoteUpdateInput;
  invoice: InvoiceUpdateInput;
  timeEntry: TimeEntryUpdateInput;
  expense: ExpenseUpdateInput;
  supplier: SupplierUpdateInput;
  purchaseOrder: PurchaseOrderUpdateInput;
  settings: StudioSettingsUpdateInput;
};

export function parseEntityCreate<K extends keyof EntityCreateMap>(
  kind: K,
  input: unknown
): ParseResult<EntityCreateMap[K]> {
  switch (kind) {
    case "client":
      return parseClientCreate(input) as ParseResult<EntityCreateMap[K]>;
    case "job":
      return parseJobCreate(input) as ParseResult<EntityCreateMap[K]>;
    case "material":
      return parseMaterialCreate(input) as ParseResult<EntityCreateMap[K]>;
    case "quote":
      return parseQuoteCreate(input) as ParseResult<EntityCreateMap[K]>;
    case "invoice":
      return parseInvoiceCreate(input) as ParseResult<EntityCreateMap[K]>;
    case "timeEntry":
      return parseTimeEntryCreate(input) as ParseResult<EntityCreateMap[K]>;
    case "expense":
      return parseExpenseCreate(input) as ParseResult<EntityCreateMap[K]>;
    case "supplier":
      return parseSupplierCreate(input) as ParseResult<EntityCreateMap[K]>;
    case "purchaseOrder":
      return parsePurchaseOrderCreate(input) as ParseResult<EntityCreateMap[K]>;
    default:
      return {
        ok: false,
        errors: [{ path: "(root)", message: `Unknown entity kind ${String(kind)}` }],
      };
  }
}

// Keep entity type imports referenced for consumers / future strict mapping.
export type ValidatedEntities = {
  Client: Client;
  Job: Job;
  Material: Material;
  Quote: Quote;
  Invoice: Invoice;
  TimeEntry: TimeEntry;
  Expense: Expense;
  Supplier: Supplier;
  PurchaseOrder: PurchaseOrder;
  StudioSettings: StudioSettings;
};
