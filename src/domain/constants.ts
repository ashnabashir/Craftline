import type { JobStage, MaterialCategory, StudioSettings } from "@/domain/types";
import { newId } from "@/lib/ids";
import { nowISO } from "@/lib/dates";

export const APP_NAME = "Craftline";
export const APP_TAGLINE = "Local-first workshop management";
export const APP_STATE_VERSION = 2;
export const STORAGE_KEY = "craftline.app.v1";

export const DEFAULT_CURRENCY = "USD" as const;
export const DEFAULT_TAX_RATE_BPS = 875;
export const DEFAULT_LABOR_RATE_CENTS = 7500;
export const DEFAULT_MARKUP_BPS = 2500;
export const DEFAULT_QUOTE_VALIDITY_DAYS = 30;
export const DEFAULT_INVOICE_DUE_DAYS = 14;
export const DEFAULT_SHOP_HOURS_PER_DAY = 8;
export const DEFAULT_WEEK_STARTS_ON = 1 as const;

export const MIN_PRIORITY = 1 as const;
export const MAX_PRIORITY = 5 as const;
export const DEFAULT_PRIORITY = 3 as const;

export const MAX_BOM_WASTE_BPS = 10_000;
export const DEFAULT_WASTE_BPS = 1000;
export const MAX_DISCOUNT_BPS = 10_000;
export const MAX_MARKUP_BPS = 50_000;
export const MAX_TAX_RATE_BPS = 5000;

export const LOW_STOCK_THRESHOLD_RATIO = 1;
export const CRITICAL_STOCK_RATIO = 0.5;
export const ABC_A_CUMULATIVE_BPS = 8000;
export const ABC_B_CUMULATIVE_BPS = 9500;

export const AGING_BUCKET_DAYS = {
  current: 0,
  bucket_1_30: 30,
  bucket_31_60: 60,
  bucket_61_90: 90,
} as const;

export const DUE_DATE_RISK = {
  safeDays: 7,
  watchDays: 3,
  criticalDays: 0,
} as const;

export const CAPACITY_OVERLOAD_BPS = 10_000;
export const CAPACITY_WARNING_BPS = 8500;

export const SEARCH_MIN_QUERY_LENGTH = 1;
export const SEARCH_RESULT_LIMIT_DEFAULT = 25;
export const RECENT_ACTIVITY_WINDOW_DAYS = 14;

export const VOLUME_DISCOUNT_TIERS = [
  { minQty: 1, discountBps: 0 },
  { minQty: 10, discountBps: 250 },
  { minQty: 25, discountBps: 500 },
  { minQty: 50, discountBps: 750 },
  { minQty: 100, discountBps: 1000 },
] as const;

export const SHOP_LOCATIONS = [
  "Main bench",
  "Assembly table",
  "Finishing booth",
  "Lumber rack A",
  "Lumber rack B",
  "Hardware cabinet",
  "Sheet goods rack",
  "Metal shop",
  "Upholstery corner",
  "Shipping bay",
  "Client pickup shelf",
  "Offsite storage",
] as const;

export const TAG_SUGGESTIONS = [
  "rush",
  "custom",
  "repair",
  "commission",
  "gallery",
  "wholesale",
  "prototype",
  "repeat-client",
  "fragile",
  "outdoor",
  "finish-critical",
  "needs-deposit",
  "client-supplied",
  "warranty",
  "showpiece",
] as const;

export const PRIORITY_OPTIONS = [
  { value: 1 as const, label: "Critical", hint: "Drop everything" },
  { value: 2 as const, label: "High", hint: "This week" },
  { value: 3 as const, label: "Normal", hint: "On schedule" },
  { value: 4 as const, label: "Low", hint: "Fit when free" },
  { value: 5 as const, label: "Backburner", hint: "No hard date" },
];

export const PAYMENT_METHODS = [
  { value: "card" as const, label: "Card" },
  { value: "bank" as const, label: "Bank transfer" },
  { value: "cash" as const, label: "Cash" },
  { value: "check" as const, label: "Check" },
  { value: "other" as const, label: "Other" },
];

export const CONTACT_PREFERENCES = [
  { value: "email" as const, label: "Email" },
  { value: "phone" as const, label: "Phone" },
  { value: "either" as const, label: "Either" },
];

export const WOOD_SPECIES = [
  "White oak",
  "Red oak",
  "Walnut",
  "Cherry",
  "Maple",
  "Ash",
  "Mahogany",
  "Teak",
  "Pine",
  "Cedar",
  "Poplar",
  "Birch",
  "Hickory",
  "Sapele",
  "Wenge",
] as const;

export const FINISH_TYPES = [
  "Oil",
  "Wax",
  "Lacquer",
  "Polyurethane",
  "Shellac",
  "Paint",
  "Stain + oil",
  "Hardwax oil",
  "Epoxy",
  "Unfinished",
] as const;

export const DEFAULT_STAGE_TEMPLATES: ReadonlyArray<{
  id: string;
  name: string;
  stages: ReadonlyArray<{ name: string; estimatedHours: number }>;
}> = [
  {
    id: "furniture-build",
    name: "Custom furniture",
    stages: [
      { name: "Design & cut list", estimatedHours: 3 },
      { name: "Material prep", estimatedHours: 4 },
      { name: "Millwork", estimatedHours: 8 },
      { name: "Joinery & assembly", estimatedHours: 10 },
      { name: "Sanding", estimatedHours: 4 },
      { name: "Finish", estimatedHours: 6 },
      { name: "Hardware & QC", estimatedHours: 2 },
      { name: "Pack & deliver", estimatedHours: 2 },
    ],
  },
  {
    id: "cabinetry",
    name: "Cabinetry",
    stages: [
      { name: "Site measure", estimatedHours: 2 },
      { name: "Shop drawings", estimatedHours: 4 },
      { name: "Case construction", estimatedHours: 12 },
      { name: "Face frames / doors", estimatedHours: 8 },
      { name: "Finish", estimatedHours: 6 },
      { name: "Install", estimatedHours: 6 },
      { name: "Punch list", estimatedHours: 2 },
    ],
  },
  {
    id: "repair",
    name: "Repair / restore",
    stages: [
      { name: "Intake assessment", estimatedHours: 1 },
      { name: "Disassembly", estimatedHours: 2 },
      { name: "Structural repair", estimatedHours: 4 },
      { name: "Surface prep", estimatedHours: 3 },
      { name: "Refinish", estimatedHours: 5 },
      { name: "Reassembly & QC", estimatedHours: 2 },
    ],
  },
  {
    id: "upholstery",
    name: "Upholstery",
    stages: [
      { name: "Strip & assess", estimatedHours: 2 },
      { name: "Frame repair", estimatedHours: 3 },
      { name: "Webbing & foam", estimatedHours: 4 },
      { name: "Cover cut & sew", estimatedHours: 5 },
      { name: "Upholster", estimatedHours: 6 },
      { name: "Detail & deliver", estimatedHours: 1 },
    ],
  },
  {
    id: "metal-fab",
    name: "Metal fabrication",
    stages: [
      { name: "Layout & cut", estimatedHours: 3 },
      { name: "Weld / fabricate", estimatedHours: 8 },
      { name: "Grind & clean", estimatedHours: 3 },
      { name: "Finish / powder", estimatedHours: 4 },
      { name: "Fit-up & install", estimatedHours: 3 },
    ],
  },
  {
    id: "quick-build",
    name: "Quick build",
    stages: [
      { name: "Prep materials", estimatedHours: 1 },
      { name: "Build", estimatedHours: 4 },
      { name: "Finish", estimatedHours: 2 },
      { name: "Ship", estimatedHours: 1 },
    ],
  },
];

export const MATERIAL_CATEGORY_DEFAULT_UNITS: Record<
  MaterialCategory,
  "each" | "board_ft" | "sq_ft" | "linear_ft" | "sheet" | "yard" | "lb" | "gallon" | "set"
> = {
  hardwood: "board_ft",
  softwood: "board_ft",
  plywood: "sheet",
  hardware: "each",
  finish: "gallon",
  adhesive: "each",
  abrasive: "each",
  upholstery: "yard",
  metal: "linear_ft",
  glass: "sq_ft",
  consumable: "each",
  packaging: "each",
  other: "each",
};

export const DOCUMENT_PREFIXES = {
  job: "JOB",
  quote: "QTE",
  invoice: "INV",
  purchaseOrder: "PO",
  payment: "PAY",
  material: "MAT",
} as const;

export const SAMPLE_ADDRESS = {
  line1: "100 Workshop Lane",
  city: "Milltown",
  region: "OR",
  postalCode: "97000",
  country: "US",
} as const;

export const SAMPLE_CLIENT_EMAIL = "client@example.test";
export const SAMPLE_STUDIO_EMAIL = "studio@example.test";
export const SAMPLE_SUPPLIER_EMAIL = "orders@supplier.example.test";

export function createDefaultSettings(partial?: Partial<StudioSettings>): StudioSettings {
  const now = nowISO();
  return {
    id: partial?.id ?? newId(),
    name: partial?.name ?? APP_NAME,
    tagline: partial?.tagline ?? APP_TAGLINE,
    email: partial?.email ?? SAMPLE_STUDIO_EMAIL,
    phone: partial?.phone ?? "+1-555-0100",
    website: partial?.website ?? "https://craftline.example.test",
    address: partial?.address ?? { ...SAMPLE_ADDRESS },
    currency: partial?.currency ?? DEFAULT_CURRENCY,
    taxRateBps: partial?.taxRateBps ?? DEFAULT_TAX_RATE_BPS,
    defaultLaborRateCents: partial?.defaultLaborRateCents ?? DEFAULT_LABOR_RATE_CENTS,
    defaultMarkupBps: partial?.defaultMarkupBps ?? DEFAULT_MARKUP_BPS,
    quoteValidityDays: partial?.quoteValidityDays ?? DEFAULT_QUOTE_VALIDITY_DAYS,
    invoiceDueDays: partial?.invoiceDueDays ?? DEFAULT_INVOICE_DUE_DAYS,
    shopHoursPerDay: partial?.shopHoursPerDay ?? DEFAULT_SHOP_HOURS_PER_DAY,
    weekStartsOn: partial?.weekStartsOn ?? DEFAULT_WEEK_STARTS_ON,
    logoInitials: partial?.logoInitials ?? "CL",
    createdAt: partial?.createdAt ?? now,
    updatedAt: partial?.updatedAt ?? now,
  };
}

export function buildStagesFromTemplate(
  templateId: string,
  overrides?: { scaleHours?: number }
): JobStage[] {
  const template = DEFAULT_STAGE_TEMPLATES.find((t) => t.id === templateId);
  if (!template) return [];
  const scale = overrides?.scaleHours ?? 1;
  return template.stages.map((stage, index) => ({
    id: newId(),
    name: stage.name,
    sortOrder: index,
    estimatedHours: Math.round(stage.estimatedHours * scale * 100) / 100,
    actualHours: 0,
    status: "pending" as const,
    notes: "",
  }));
}

export function listStageTemplateOptions(): Array<{ id: string; name: string; stageCount: number; totalHours: number }> {
  return DEFAULT_STAGE_TEMPLATES.map((t) => ({
    id: t.id,
    name: t.name,
    stageCount: t.stages.length,
    totalHours: t.stages.reduce((sum, s) => sum + s.estimatedHours, 0),
  }));
}

export function isShopLocation(location: string): boolean {
  return (SHOP_LOCATIONS as readonly string[]).includes(location);
}

export function suggestTags(query: string, limit = 8): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...TAG_SUGGESTIONS].slice(0, limit);
  return TAG_SUGGESTIONS.filter((t) => t.includes(q)).slice(0, limit);
}

export function volumeDiscountBpsForQty(qty: number): number {
  if (!Number.isFinite(qty) || qty <= 0) return 0;
  let best = 0;
  for (const tier of VOLUME_DISCOUNT_TIERS) {
    if (qty >= tier.minQty) best = tier.discountBps;
  }
  return best;
}

export function clampBps(bps: number, max = MAX_MARKUP_BPS): number {
  if (!Number.isFinite(bps)) return 0;
  return Math.max(0, Math.min(Math.round(bps), max));
}

export function clampPriority(value: number): 1 | 2 | 3 | 4 | 5 {
  const n = Math.round(value);
  if (n <= 1) return 1;
  if (n >= 5) return 5;
  return n as 1 | 2 | 3 | 4 | 5;
}

/** Alias used by storage / migrations. */
export const STATE_VERSION = APP_STATE_VERSION;

export const PIPELINE_ACTIVE_STATUSES = [
  "inquiry",
  "quoted",
  "approved",
  "in_production",
  "finishing",
  "ready",
] as const;

export const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: "LayoutDashboard" },
  { href: "/clients", label: "Clients", icon: "Users" },
  { href: "/jobs", label: "Jobs", icon: "Hammer" },
  { href: "/materials", label: "Materials", icon: "Boxes" },
  { href: "/quotes", label: "Quotes", icon: "FileText" },
  { href: "/invoices", label: "Invoices", icon: "Receipt" },
  { href: "/time", label: "Time", icon: "Clock" },
  { href: "/expenses", label: "Expenses", icon: "Wallet" },
  { href: "/suppliers", label: "Suppliers", icon: "Truck" },
  { href: "/purchase-orders", label: "Purchase orders", icon: "ClipboardList" },
  { href: "/reports", label: "Reports", icon: "BarChart3" },
  { href: "/settings", label: "Settings", icon: "Settings" },
] as const;

export const WORKER_NAMES = [
  "Jonah Hartwell",
  "Elena Voss",
  "Marcus Okoye",
  "Priya Chen",
  "Theo Brennan",
  "Ava Sato",
  "Kai Nguyen",
  "Sienna Alvarez",
  "Owen Kline",
  "Nora Mercer",
] as const;
