import type {
  ActivityKind,
  ExpenseCategory,
  InvoiceStatus,
  JobStatus,
  MaterialCategory,
  MaterialUnit,
  QuoteStatus,
} from "@/domain/types";

export type BadgeTone =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "accent";

export interface StatusLabel {
  value: string;
  label: string;
  tone: BadgeTone;
  description: string;
}

export const JOB_STATUS_ORDER: JobStatus[] = [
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
];

export const QUOTE_STATUS_ORDER: QuoteStatus[] = [
  "draft",
  "sent",
  "accepted",
  "declined",
  "expired",
  "superseded",
];

export const INVOICE_STATUS_ORDER: InvoiceStatus[] = [
  "draft",
  "sent",
  "partial",
  "paid",
  "overdue",
  "void",
];

export const PO_STATUS_ORDER = [
  "draft",
  "ordered",
  "partial",
  "received",
  "cancelled",
] as const;

export const STAGE_STATUS_ORDER = ["pending", "active", "done", "skipped"] as const;

export const JOB_STATUS_LABELS: Record<JobStatus, StatusLabel> = {
  inquiry: {
    value: "inquiry",
    label: "Inquiry",
    tone: "neutral",
    description: "Initial client request, not yet quoted",
  },
  quoted: {
    value: "quoted",
    label: "Quoted",
    tone: "info",
    description: "Quote sent or attached; awaiting decision",
  },
  approved: {
    value: "approved",
    label: "Approved",
    tone: "accent",
    description: "Client approved; ready to schedule",
  },
  in_production: {
    value: "in_production",
    label: "In production",
    tone: "warning",
    description: "Active shop work in progress",
  },
  finishing: {
    value: "finishing",
    label: "Finishing",
    tone: "warning",
    description: "Sanding, finish, or final assembly",
  },
  ready: {
    value: "ready",
    label: "Ready",
    tone: "success",
    description: "Complete and waiting for pickup or delivery",
  },
  delivered: {
    value: "delivered",
    label: "Delivered",
    tone: "success",
    description: "Handed off to the client",
  },
  invoiced: {
    value: "invoiced",
    label: "Invoiced",
    tone: "info",
    description: "Invoice issued against this job",
  },
  paid: {
    value: "paid",
    label: "Paid",
    tone: "success",
    description: "Fully paid and closed",
  },
  on_hold: {
    value: "on_hold",
    label: "On hold",
    tone: "danger",
    description: "Paused pending materials, payment, or client",
  },
  cancelled: {
    value: "cancelled",
    label: "Cancelled",
    tone: "neutral",
    description: "Job cancelled; inventory should be released",
  },
};

export const QUOTE_STATUS_LABELS: Record<QuoteStatus, StatusLabel> = {
  draft: {
    value: "draft",
    label: "Draft",
    tone: "neutral",
    description: "Editable quote not yet shared",
  },
  sent: {
    value: "sent",
    label: "Sent",
    tone: "info",
    description: "Shared with client and awaiting response",
  },
  accepted: {
    value: "accepted",
    label: "Accepted",
    tone: "success",
    description: "Client accepted terms and pricing",
  },
  declined: {
    value: "declined",
    label: "Declined",
    tone: "danger",
    description: "Client declined this version",
  },
  expired: {
    value: "expired",
    label: "Expired",
    tone: "warning",
    description: "Past validity date without acceptance",
  },
  superseded: {
    value: "superseded",
    label: "Superseded",
    tone: "neutral",
    description: "Replaced by a newer quote version",
  },
};

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, StatusLabel> = {
  draft: {
    value: "draft",
    label: "Draft",
    tone: "neutral",
    description: "Not yet issued to the client",
  },
  sent: {
    value: "sent",
    label: "Sent",
    tone: "info",
    description: "Issued and awaiting payment",
  },
  partial: {
    value: "partial",
    label: "Partial",
    tone: "warning",
    description: "Partially paid against total due",
  },
  paid: {
    value: "paid",
    label: "Paid",
    tone: "success",
    description: "Fully settled",
  },
  overdue: {
    value: "overdue",
    label: "Overdue",
    tone: "danger",
    description: "Past due date with balance remaining",
  },
  void: {
    value: "void",
    label: "Void",
    tone: "neutral",
    description: "Cancelled and excluded from AR",
  },
};

export const PO_STATUS_LABELS: Record<
  (typeof PO_STATUS_ORDER)[number],
  StatusLabel
> = {
  draft: {
    value: "draft",
    label: "Draft",
    tone: "neutral",
    description: "Purchase order not yet placed",
  },
  ordered: {
    value: "ordered",
    label: "Ordered",
    tone: "info",
    description: "Sent to supplier; awaiting receipt",
  },
  partial: {
    value: "partial",
    label: "Partial",
    tone: "warning",
    description: "Some lines received",
  },
  received: {
    value: "received",
    label: "Received",
    tone: "success",
    description: "All lines fully received",
  },
  cancelled: {
    value: "cancelled",
    label: "Cancelled",
    tone: "neutral",
    description: "Order cancelled with supplier",
  },
};

export const STAGE_STATUS_LABELS: Record<
  (typeof STAGE_STATUS_ORDER)[number],
  StatusLabel
> = {
  pending: {
    value: "pending",
    label: "Pending",
    tone: "neutral",
    description: "Not started",
  },
  active: {
    value: "active",
    label: "Active",
    tone: "warning",
    description: "Currently in progress",
  },
  done: {
    value: "done",
    label: "Done",
    tone: "success",
    description: "Completed",
  },
  skipped: {
    value: "skipped",
    label: "Skipped",
    tone: "neutral",
    description: "Intentionally skipped",
  },
};

export const MATERIAL_CATEGORY_LABELS: Record<MaterialCategory, string> = {
  hardwood: "Hardwood",
  softwood: "Softwood",
  plywood: "Plywood & sheet goods",
  hardware: "Hardware",
  finish: "Finish & coatings",
  adhesive: "Adhesives",
  abrasive: "Abrasives",
  upholstery: "Upholstery",
  metal: "Metal",
  glass: "Glass",
  consumable: "Consumables",
  packaging: "Packaging",
  other: "Other",
};

export const MATERIAL_UNIT_LABELS: Record<MaterialUnit, string> = {
  each: "Each",
  board_ft: "Board foot",
  sq_ft: "Square foot",
  linear_ft: "Linear foot",
  sheet: "Sheet",
  yard: "Yard",
  lb: "Pound",
  oz: "Ounce",
  gallon: "Gallon",
  liter: "Liter",
  hour: "Hour",
  set: "Set",
};

export const MATERIAL_UNIT_SHORT: Record<MaterialUnit, string> = {
  each: "ea",
  board_ft: "bf",
  sq_ft: "ft²",
  linear_ft: "lf",
  sheet: "sht",
  yard: "yd",
  lb: "lb",
  oz: "oz",
  gallon: "gal",
  liter: "L",
  hour: "hr",
  set: "set",
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  materials: "Materials",
  tools: "Tools & equipment",
  shop_rent: "Shop rent",
  utilities: "Utilities",
  shipping: "Shipping & freight",
  marketing: "Marketing",
  insurance: "Insurance",
  subcontract: "Subcontract",
  software: "Software",
  travel: "Travel",
  other: "Other",
};

export const ACTIVITY_KIND_LABELS: Record<ActivityKind, string> = {
  created: "Created",
  updated: "Updated",
  status_change: "Status change",
  note: "Note",
  payment: "Payment",
  material_use: "Material use",
  time_logged: "Time logged",
  quote_sent: "Quote sent",
  invoice_sent: "Invoice sent",
};

export const PRIORITY_LABELS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: "Critical",
  2: "High",
  3: "Normal",
  4: "Low",
  5: "Backburner",
};

export const PRIORITY_TONES: Record<1 | 2 | 3 | 4 | 5, BadgeTone> = {
  1: "danger",
  2: "warning",
  3: "info",
  4: "neutral",
  5: "neutral",
};

export const PAYMENT_METHOD_LABELS: Record<
  "card" | "bank" | "cash" | "check" | "other",
  string
> = {
  card: "Card",
  bank: "Bank transfer",
  cash: "Cash",
  check: "Check",
  other: "Other",
};

export const CONTACT_PREF_LABELS: Record<"email" | "phone" | "either", string> = {
  email: "Email",
  phone: "Phone",
  either: "Either",
};

export const QUOTE_LINE_KIND_LABELS: Record<"labor" | "material" | "other", string> = {
  labor: "Labor",
  material: "Material",
  other: "Other",
};

export const INVOICE_LINE_KIND_LABELS: Record<
  "labor" | "material" | "deposit" | "other",
  string
> = {
  labor: "Labor",
  material: "Material",
  deposit: "Deposit",
  other: "Other",
};

export const ABC_CLASS_LABELS: Record<"A" | "B" | "C", string> = {
  A: "Class A — high value",
  B: "Class B — medium value",
  C: "Class C — low value",
};

export const AGING_BUCKET_LABELS: Record<string, string> = {
  current: "Current",
  "1_30": "1–30 days",
  "31_60": "31–60 days",
  "61_90": "61–90 days",
  "90_plus": "90+ days",
};

export const BADGE_TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "bg-stone-100 text-stone-700 border-stone-200",
  info: "bg-sky-50 text-sky-800 border-sky-200",
  success: "bg-emerald-50 text-emerald-800 border-emerald-200",
  warning: "bg-amber-50 text-amber-900 border-amber-200",
  danger: "bg-rose-50 text-rose-800 border-rose-200",
  accent: "bg-teal-50 text-teal-900 border-teal-200",
};

export function jobStatusLabel(status: JobStatus): string {
  return JOB_STATUS_LABELS[status]?.label ?? status;
}

export function quoteStatusLabel(status: QuoteStatus): string {
  return QUOTE_STATUS_LABELS[status]?.label ?? status;
}

export function invoiceStatusLabel(status: InvoiceStatus): string {
  return INVOICE_STATUS_LABELS[status]?.label ?? status;
}

export function poStatusLabel(status: (typeof PO_STATUS_ORDER)[number]): string {
  return PO_STATUS_LABELS[status]?.label ?? status;
}

export function materialCategoryLabel(category: MaterialCategory): string {
  return MATERIAL_CATEGORY_LABELS[category] ?? category;
}

export function materialUnitLabel(unit: MaterialUnit, short = false): string {
  return short ? MATERIAL_UNIT_SHORT[unit] : MATERIAL_UNIT_LABELS[unit];
}

export function expenseCategoryLabel(category: ExpenseCategory): string {
  return EXPENSE_CATEGORY_LABELS[category] ?? category;
}

export function priorityLabel(priority: 1 | 2 | 3 | 4 | 5): string {
  return PRIORITY_LABELS[priority];
}

export function activityKindLabel(kind: ActivityKind): string {
  return ACTIVITY_KIND_LABELS[kind] ?? kind;
}

export function badgeToneForJob(status: JobStatus): BadgeTone {
  return JOB_STATUS_LABELS[status]?.tone ?? "neutral";
}

export function badgeToneForQuote(status: QuoteStatus): BadgeTone {
  return QUOTE_STATUS_LABELS[status]?.tone ?? "neutral";
}

export function badgeToneForInvoice(status: InvoiceStatus): BadgeTone {
  return INVOICE_STATUS_LABELS[status]?.tone ?? "neutral";
}

export function badgeClasses(tone: BadgeTone): string {
  return BADGE_TONE_CLASSES[tone];
}

export function compareJobStatus(a: JobStatus, b: JobStatus): number {
  return JOB_STATUS_ORDER.indexOf(a) - JOB_STATUS_ORDER.indexOf(b);
}

export function compareQuoteStatus(a: QuoteStatus, b: QuoteStatus): number {
  return QUOTE_STATUS_ORDER.indexOf(a) - QUOTE_STATUS_ORDER.indexOf(b);
}

export function compareInvoiceStatus(a: InvoiceStatus, b: InvoiceStatus): number {
  return INVOICE_STATUS_ORDER.indexOf(a) - INVOICE_STATUS_ORDER.indexOf(b);
}

export function isTerminalJobStatus(status: JobStatus): boolean {
  return status === "paid" || status === "cancelled";
}

export function isOpenJobStatus(status: JobStatus): boolean {
  return !isTerminalJobStatus(status) && status !== "delivered";
}

export function isCollectibleInvoiceStatus(status: InvoiceStatus): boolean {
  return status === "sent" || status === "partial" || status === "overdue";
}

export function formatEnumList(values: string[], labels: Record<string, string>): string {
  return values.map((v) => labels[v] ?? v).join(", ");
}
