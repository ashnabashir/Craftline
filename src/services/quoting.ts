import type {
  BomLine,
  Job,
  Material,
  Quote,
  QuoteLine,
  QuoteStatus,
  StudioSettings,
  TimeEntry,
} from "@/domain/types";
import {
  DEFAULT_QUOTE_VALIDITY_DAYS,
  DOCUMENT_PREFIXES,
  MAX_DISCOUNT_BPS,
} from "@/domain/constants";
import {
  computeLaborBreakdown,
  computeQuoteTotals,
  costBom,
  quoteLineExtendedCents,
} from "@/services/costing";
import { applyBps, withMarkup } from "@/lib/money";
import { addDaysISO, daysUntil, isOverdue, nowISO, todayISO } from "@/lib/dates";
import { newId, nextSequential } from "@/lib/ids";
import { canTransitionQuote, transitionQuote } from "@/services/status-machines";

export type QuoteLineSort =
  | "kind"
  | "description"
  | "amount_asc"
  | "amount_desc"
  | "manual";

export interface BuildQuoteOptions {
  title?: string;
  intro?: string;
  notes?: string;
  discountBps?: number;
  taxRateBps?: number;
  validityDays?: number;
  includeLabor?: boolean;
  includeMaterials?: boolean;
  laborDescription?: string;
  markupMaterials?: boolean;
  existingNumbers?: string[];
  asOfISO?: string;
}

export interface QuoteValidity {
  valid: boolean;
  status: QuoteStatus;
  validUntil: string;
  daysRemaining: number;
  reasons: string[];
  shouldExpire: boolean;
}

export interface QuoteVersionDiff {
  added: QuoteLine[];
  removed: QuoteLine[];
  changed: Array<{
    before: QuoteLine;
    after: QuoteLine;
    fields: string[];
  }>;
  totalsBefore: ReturnType<typeof computeQuoteTotals>;
  totalsAfter: ReturnType<typeof computeQuoteTotals>;
  totalDeltaCents: number;
  discountDeltaBps: number;
}

export interface AcceptanceCheck {
  ok: boolean;
  blockers: string[];
  warnings: string[];
}

function clampBps(n: number, max = MAX_DISCOUNT_BPS): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(Math.round(n), max));
}

function clampQty(n: number): number {
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

export function createQuoteLine(
  partial: Omit<QuoteLine, "id"> & { id?: string }
): QuoteLine {
  return {
    id: partial.id ?? newId(),
    kind: partial.kind,
    description: partial.description.trim() || "Line item",
    quantity: clampQty(partial.quantity),
    unitPriceCents: Math.max(0, Math.round(partial.unitPriceCents || 0)),
    materialId: partial.materialId,
  };
}

export function buildLaborQuoteLine(
  job: Pick<Job, "estimatedHours" | "laborRateCents" | "title">,
  opts?: { description?: string; hours?: number; rateCents?: number }
): QuoteLine {
  const hours = clampQty(opts?.hours ?? job.estimatedHours);
  const rate = Math.max(0, Math.round(opts?.rateCents ?? job.laborRateCents));
  return createQuoteLine({
    kind: "labor",
    description: opts?.description ?? `Labor — ${job.title}`,
    quantity: hours,
    unitPriceCents: rate,
  });
}

export function buildMaterialQuoteLines(
  bom: BomLine[],
  materialsById: Map<string, Material> | Record<string, Material>,
  opts?: { markupBps?: number; useSellPrice?: boolean }
): QuoteLine[] {
  const summary = costBom(bom, materialsById, {
    markupBps: opts?.markupBps ?? 0,
    preferSnapshot: true,
  });
  const lookup = (id: string): Material | undefined => {
    if (materialsById instanceof Map) return materialsById.get(id);
    return materialsById[id];
  };

  return summary.lines.map((line) => {
    const material = lookup(line.materialId);
    const unitPrice =
      opts?.useSellPrice !== false
        ? line.sellUnitCents
        : opts?.markupBps != null
          ? withMarkup(line.unitCostCents, opts.markupBps)
          : line.unitCostCents;
    return createQuoteLine({
      kind: "material",
      description: material
        ? `${material.name}${material.sku ? ` (${material.sku})` : ""}`
        : `Material ${line.materialId}`,
      quantity: line.effectiveQty,
      unitPriceCents: unitPrice,
      materialId: line.materialId,
    });
  });
}

export function buildQuoteFromJob(
  job: Job,
  settings: Pick<
    StudioSettings,
    "taxRateBps" | "quoteValidityDays" | "defaultMarkupBps"
  >,
  materialsById: Map<string, Material> | Record<string, Material>,
  opts: BuildQuoteOptions = {}
): Quote {
  const lines: QuoteLine[] = [];
  if (opts.includeLabor !== false) {
    const labor = computeLaborBreakdown(job);
    lines.push(
      buildLaborQuoteLine(job, {
        description: opts.laborDescription,
        hours: labor.estimatedHours,
        rateCents: job.laborRateCents,
      })
    );
  }
  if (opts.includeMaterials !== false) {
    lines.push(
      ...buildMaterialQuoteLines(job.bom ?? [], materialsById, {
        markupBps: opts.markupMaterials === false ? 0 : job.markupBps || settings.defaultMarkupBps,
        useSellPrice: true,
      })
    );
  }

  const asOf = opts.asOfISO ?? todayISO();
  const validityDays = opts.validityDays ?? settings.quoteValidityDays ?? DEFAULT_QUOTE_VALIDITY_DAYS;
  const now = nowISO();

  return {
    id: newId(),
    number: nextSequential(opts.existingNumbers ?? [], DOCUMENT_PREFIXES.quote),
    clientId: job.clientId,
    jobId: job.id,
    status: "draft",
    title: opts.title ?? job.title,
    intro:
      opts.intro ??
      `Thank you for the opportunity to quote ${job.title}. This estimate covers materials and shop labor as specified.`,
    lines: sortQuoteLines(lines, "kind"),
    discountBps: clampBps(opts.discountBps ?? 0),
    taxRateBps: clampBps(opts.taxRateBps ?? settings.taxRateBps, 10_000),
    validUntil: addDaysISO(asOf, validityDays),
    notes: opts.notes ?? "",
    createdAt: now,
    updatedAt: now,
  };
}

export function buildQuoteFromTimeAndBom(
  input: {
    clientId: string;
    title: string;
    jobId?: string;
    bom: BomLine[];
    timeEntries: TimeEntry[];
    laborRateCents: number;
    markupBps: number;
    taxRateBps: number;
    validityDays?: number;
    existingNumbers?: string[];
  },
  materialsById: Map<string, Material> | Record<string, Material>
): Quote {
  const laborHours =
    input.timeEntries.reduce((sum, e) => sum + Math.max(0, e.minutes), 0) / 60;
  const lines: QuoteLine[] = [
    createQuoteLine({
      kind: "labor",
      description: `Shop labor — ${input.title}`,
      quantity: Math.round(laborHours * 100) / 100 || 1,
      unitPriceCents: input.laborRateCents,
    }),
    ...buildMaterialQuoteLines(input.bom, materialsById, {
      markupBps: input.markupBps,
    }),
  ];
  const now = nowISO();
  return {
    id: newId(),
    number: nextSequential(input.existingNumbers ?? [], DOCUMENT_PREFIXES.quote),
    clientId: input.clientId,
    jobId: input.jobId,
    status: "draft",
    title: input.title,
    intro: "",
    lines,
    discountBps: 0,
    taxRateBps: clampBps(input.taxRateBps, 10_000),
    validUntil: addDaysISO(todayISO(), input.validityDays ?? DEFAULT_QUOTE_VALIDITY_DAYS),
    notes: "",
    createdAt: now,
    updatedAt: now,
  };
}

export function sortQuoteLines(lines: QuoteLine[], sort: QuoteLineSort): QuoteLine[] {
  const copy = [...(lines ?? [])];
  const kindOrder = { labor: 0, material: 1, other: 2 };
  switch (sort) {
    case "kind":
      return copy.sort(
        (a, b) =>
          kindOrder[a.kind] - kindOrder[b.kind] ||
          a.description.localeCompare(b.description)
      );
    case "description":
      return copy.sort((a, b) => a.description.localeCompare(b.description));
    case "amount_asc":
      return copy.sort(
        (a, b) => quoteLineExtendedCents(a) - quoteLineExtendedCents(b)
      );
    case "amount_desc":
      return copy.sort(
        (a, b) => quoteLineExtendedCents(b) - quoteLineExtendedCents(a)
      );
    case "manual":
    default:
      return copy;
  }
}

export function assessQuoteValidity(
  quote: Quote,
  asOfISO = todayISO()
): QuoteValidity {
  const reasons: string[] = [];
  if (!quote.lines?.length) reasons.push("Quote has no line items");
  if (quote.lines?.some((l) => l.quantity <= 0)) {
    reasons.push("One or more lines have zero quantity");
  }
  if (quote.lines?.some((l) => l.unitPriceCents < 0)) {
    reasons.push("One or more lines have negative unit price");
  }
  const daysRemaining = daysUntil(quote.validUntil, new Date(`${asOfISO}T12:00:00`));
  const shouldExpire =
    quote.status === "sent" &&
    (isOverdue(quote.validUntil, new Date(`${asOfISO}T12:00:00`)) || daysRemaining < 0);

  if (shouldExpire) reasons.push("Quote is past its validity date");
  if (quote.status === "expired") reasons.push("Quote already marked expired");
  if (quote.status === "superseded") reasons.push("Quote has been superseded");
  if (quote.status === "declined") reasons.push("Quote was declined");

  const valid =
    reasons.length === 0 &&
    (quote.status === "draft" || quote.status === "sent" || quote.status === "accepted");

  return {
    valid,
    status: quote.status,
    validUntil: quote.validUntil,
    daysRemaining,
    reasons,
    shouldExpire,
  };
}

export function expireQuotesIfNeeded(
  quotes: Quote[],
  asOfISO = todayISO()
): Quote[] {
  return (quotes ?? []).map((quote) => {
    const assessment = assessQuoteValidity(quote, asOfISO);
    if (!assessment.shouldExpire) return quote;
    const result = transitionQuote(quote, "expired", { at: `${asOfISO}T12:00:00.000Z` });
    return result.ok ? result.entity : quote;
  });
}

export function transitionQuoteStatus(
  quote: Quote,
  to: QuoteStatus,
  opts?: { at?: string; force?: boolean }
): { ok: boolean; quote: Quote; reason: string } {
  if (!opts?.force) {
    const gate = canTransitionQuote(quote.status, to);
    if (!gate.ok) return { ok: false, quote, reason: gate.reason };
  }
  const result = transitionQuote(quote, to, { at: opts?.at, force: opts?.force });
  if (!result.ok) return { ok: false, quote, reason: result.reason };
  return { ok: true, quote: result.entity, reason: result.reason };
}

export function markQuoteSent(quote: Quote, at = nowISO()): {
  ok: boolean;
  quote: Quote;
  reason: string;
} {
  const validity = assessQuoteValidity(quote, at.slice(0, 10));
  if (!quote.lines.length) {
    return { ok: false, quote, reason: "Cannot send an empty quote" };
  }
  if (validity.shouldExpire) {
    return { ok: false, quote, reason: "Extend validity before sending" };
  }
  return transitionQuoteStatus(quote, "sent", { at });
}

export function markQuoteAccepted(quote: Quote, at = nowISO()): {
  ok: boolean;
  quote: Quote;
  reason: string;
} {
  const check = checkQuoteAcceptance(quote, at.slice(0, 10));
  if (!check.ok) {
    return { ok: false, quote, reason: check.blockers.join("; ") };
  }
  return transitionQuoteStatus(quote, "accepted", { at });
}

export function markQuoteDeclined(quote: Quote, at = nowISO()): {
  ok: boolean;
  quote: Quote;
  reason: string;
} {
  return transitionQuoteStatus(quote, "declined", { at });
}

export function supersedeQuote(
  oldQuote: Quote,
  replacement: Quote,
  at = nowISO()
): { oldQuote: Quote; replacement: Quote; ok: boolean; reason: string } {
  const oldResult = transitionQuoteStatus(oldQuote, "superseded", { at });
  if (!oldResult.ok) {
    return {
      oldQuote,
      replacement,
      ok: false,
      reason: oldResult.reason,
    };
  }
  return {
    oldQuote: oldResult.quote,
    replacement: {
      ...replacement,
      updatedAt: at,
    },
    ok: true,
    reason: `Quote ${oldQuote.number} superseded by ${replacement.number}`,
  };
}

export function applyQuoteDiscount(
  quote: Quote,
  discountBps: number
): Quote {
  return {
    ...quote,
    discountBps: clampBps(discountBps),
    updatedAt: nowISO(),
  };
}

export function applyQuoteDiscountAmount(
  quote: Quote,
  discountCents: number
): Quote {
  const totals = computeQuoteTotals({ ...quote, discountBps: 0 });
  const sub = totals.subtotalBeforeDiscountCents;
  const disc = Math.max(0, Math.min(Math.round(discountCents), sub));
  const discountBps = sub > 0 ? Math.round((disc / sub) * 10_000) : 0;
  return applyQuoteDiscount(quote, discountBps);
}

export function applyLineDiscount(
  line: QuoteLine,
  discountBps: number
): QuoteLine {
  const bps = clampBps(discountBps);
  return {
    ...line,
    unitPriceCents: Math.max(
      0,
      line.unitPriceCents - applyBps(line.unitPriceCents, bps)
    ),
  };
}

export function compareQuoteVersions(
  before: Quote,
  after: Quote
): QuoteVersionDiff {
  const beforeByKey = new Map(
    before.lines.map((l) => [lineIdentity(l), l] as const)
  );
  const afterByKey = new Map(after.lines.map((l) => [lineIdentity(l), l] as const));

  const added: QuoteLine[] = [];
  const removed: QuoteLine[] = [];
  const changed: QuoteVersionDiff["changed"] = [];

  for (const [key, line] of afterByKey) {
    const prev = beforeByKey.get(key);
    if (!prev) {
      added.push(line);
      continue;
    }
    const fields: string[] = [];
    if (prev.quantity !== line.quantity) fields.push("quantity");
    if (prev.unitPriceCents !== line.unitPriceCents) fields.push("unitPriceCents");
    if (prev.description !== line.description) fields.push("description");
    if (prev.kind !== line.kind) fields.push("kind");
    if (fields.length) changed.push({ before: prev, after: line, fields });
    beforeByKey.delete(key);
  }
  for (const line of beforeByKey.values()) removed.push(line);

  const totalsBefore = computeQuoteTotals(before);
  const totalsAfter = computeQuoteTotals(after);

  return {
    added,
    removed,
    changed,
    totalsBefore,
    totalsAfter,
    totalDeltaCents: totalsAfter.totalCents - totalsBefore.totalCents,
    discountDeltaBps: after.discountBps - before.discountBps,
  };
}

function lineIdentity(line: QuoteLine): string {
  if (line.materialId) return `material:${line.materialId}`;
  return `${line.kind}:${line.description.trim().toLowerCase()}`;
}

export function checkQuoteAcceptance(
  quote: Quote,
  asOfISO = todayISO()
): AcceptanceCheck {
  const blockers: string[] = [];
  const warnings: string[] = [];
  const validity = assessQuoteValidity(quote, asOfISO);

  if (quote.status !== "sent" && quote.status !== "draft") {
    blockers.push(`Cannot accept quote in status "${quote.status}"`);
  }
  if (!quote.lines.length) blockers.push("Quote has no lines");
  if (validity.shouldExpire || validity.daysRemaining < 0) {
    blockers.push("Quote is expired");
  }
  if (quote.discountBps > 4000) {
    warnings.push("Discount exceeds 40%");
  }
  const totals = computeQuoteTotals(quote);
  if (totals.totalCents <= 0) blockers.push("Quote total must be positive");
  if (validity.daysRemaining <= 2 && validity.daysRemaining >= 0) {
    warnings.push("Quote expires within 2 days");
  }

  return { ok: blockers.length === 0, blockers, warnings };
}

export function convertQuoteToJobUpdates(
  quote: Quote,
  job: Job
): {
  ok: boolean;
  reason: string;
  job?: Job;
  quote?: Quote;
} {
  if (quote.status !== "accepted" && quote.status !== "sent") {
    return {
      ok: false,
      reason: "Quote must be sent or accepted before converting to job updates",
    };
  }
  if (quote.jobId && quote.jobId !== job.id) {
    return { ok: false, reason: "Quote is linked to a different job" };
  }
  if (quote.clientId !== job.clientId) {
    return { ok: false, reason: "Quote client does not match job client" };
  }

  const totals = computeQuoteTotals(quote);
  const laborLines = quote.lines.filter((l) => l.kind === "labor");
  const estimatedHours = laborLines.reduce((sum, l) => sum + clampQty(l.quantity), 0);
  const blendedRate =
    estimatedHours > 0
      ? Math.round(
          laborLines.reduce(
            (sum, l) => sum + clampQty(l.quantity) * l.unitPriceCents,
            0
          ) / estimatedHours
        )
      : job.laborRateCents;

  const accepted =
    quote.status === "accepted"
      ? quote
      : markQuoteAccepted(quote).quote;

  const now = nowISO();
  const updatedJob: Job = {
    ...job,
    title: job.title || quote.title,
    status:
      job.status === "inquiry" || job.status === "quoted" ? "approved" : job.status,
    estimatedHours: estimatedHours || job.estimatedHours,
    laborRateCents: blendedRate,
    quoteId: accepted.id,
    updatedAt: now,
  };

  return {
    ok: true,
    reason: `Applied quote ${quote.number} (total ${totals.totalCents} cents) to job ${job.number}`,
    job: updatedJob,
    quote: { ...accepted, jobId: job.id, updatedAt: now },
  };
}

export function duplicateQuote(
  quote: Quote,
  opts?: { existingNumbers?: string[]; asNewDraft?: boolean; validityDays?: number }
): Quote {
  const now = nowISO();
  return {
    ...quote,
    id: newId(),
    number: nextSequential(opts?.existingNumbers ?? [], DOCUMENT_PREFIXES.quote),
    status: opts?.asNewDraft === false ? quote.status : "draft",
    lines: quote.lines.map((l) => ({ ...l, id: newId() })),
    validUntil: addDaysISO(
      todayISO(),
      opts?.validityDays ?? DEFAULT_QUOTE_VALIDITY_DAYS
    ),
    sentAt: undefined,
    acceptedAt: undefined,
    createdAt: now,
    updatedAt: now,
  };
}

export function reviseQuote(
  quote: Quote,
  mutator: (lines: QuoteLine[]) => QuoteLine[],
  opts?: { existingNumbers?: string[]; supersede?: boolean }
): { revised: Quote; previous: Quote } {
  const revised = duplicateQuote(quote, {
    existingNumbers: opts?.existingNumbers,
    asNewDraft: true,
  });
  revised.lines = sortQuoteLines(mutator(quote.lines.map((l) => ({ ...l }))), "kind");
  revised.title = quote.title;
  revised.intro = quote.intro;
  revised.discountBps = quote.discountBps;
  revised.taxRateBps = quote.taxRateBps;
  revised.notes = quote.notes;
  revised.clientId = quote.clientId;
  revised.jobId = quote.jobId;

  let previous = quote;
  if (opts?.supersede !== false && (quote.status === "sent" || quote.status === "draft")) {
    const result = transitionQuoteStatus(quote, "superseded");
    if (result.ok) previous = result.quote;
  }

  return { revised, previous };
}

export function quoteLineSubtotal(lines: QuoteLine[]): number {
  return lines.reduce((sum, l) => sum + quoteLineExtendedCents(l), 0);
}

export function replaceQuoteLine(
  quote: Quote,
  lineId: string,
  patch: Partial<QuoteLine>
): Quote {
  return {
    ...quote,
    lines: quote.lines.map((line) =>
      line.id === lineId
        ? {
            ...line,
            ...patch,
            id: line.id,
            quantity:
              patch.quantity != null ? clampQty(patch.quantity) : line.quantity,
            unitPriceCents:
              patch.unitPriceCents != null
                ? Math.max(0, Math.round(patch.unitPriceCents))
                : line.unitPriceCents,
          }
        : line
    ),
    updatedAt: nowISO(),
  };
}

export function addQuoteLine(quote: Quote, line: Omit<QuoteLine, "id"> | QuoteLine): Quote {
  const next = createQuoteLine(line);
  return {
    ...quote,
    lines: [...quote.lines, next],
    updatedAt: nowISO(),
  };
}

export function removeQuoteLine(quote: Quote, lineId: string): Quote {
  return {
    ...quote,
    lines: quote.lines.filter((l) => l.id !== lineId),
    updatedAt: nowISO(),
  };
}

export function extendQuoteValidity(
  quote: Quote,
  days: number,
  fromISO = todayISO()
): Quote {
  const safeDays = Math.max(1, Math.round(days));
  return {
    ...quote,
    validUntil: addDaysISO(fromISO, safeDays),
    updatedAt: nowISO(),
  };
}

export function quotesForClient(quotes: Quote[], clientId: string): Quote[] {
  return (quotes ?? [])
    .filter((q) => q.clientId === clientId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function latestQuoteForJob(quotes: Quote[], jobId: string): Quote | undefined {
  return (quotes ?? [])
    .filter((q) => q.jobId === jobId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}

export function quoteAcceptanceRate(quotes: Quote[]): {
  sent: number;
  accepted: number;
  declined: number;
  expired: number;
  rateBps: number;
} {
  let sent = 0;
  let accepted = 0;
  let declined = 0;
  let expired = 0;
  for (const q of quotes ?? []) {
    if (["sent", "accepted", "declined", "expired", "superseded"].includes(q.status)) {
      sent += 1;
    }
    if (q.status === "accepted") accepted += 1;
    if (q.status === "declined") declined += 1;
    if (q.status === "expired") expired += 1;
  }
  return {
    sent,
    accepted,
    declined,
    expired,
    rateBps: sent > 0 ? Math.round((accepted / sent) * 10_000) : 0,
  };
}

export function summarizeQuotePipeline(quotes: Quote[]): Record<
  QuoteStatus,
  { count: number; totalCents: number }
> {
  const base = (): { count: number; totalCents: number } => ({
    count: 0,
    totalCents: 0,
  });
  const summary: Record<QuoteStatus, { count: number; totalCents: number }> = {
    draft: base(),
    sent: base(),
    accepted: base(),
    declined: base(),
    expired: base(),
    superseded: base(),
  };
  for (const quote of quotes ?? []) {
    const totals = computeQuoteTotals(quote);
    summary[quote.status].count += 1;
    summary[quote.status].totalCents += totals.totalCents;
  }
  return summary;
}

export function mergeQuoteLines(lines: QuoteLine[]): QuoteLine[] {
  const map = new Map<string, QuoteLine>();
  for (const line of lines ?? []) {
    const key = lineIdentity(line);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, { ...line });
      continue;
    }
    const totalQty = clampQty(existing.quantity) + clampQty(line.quantity);
    const weighted =
      totalQty > 0
        ? Math.round(
            (existing.quantity * existing.unitPriceCents +
              line.quantity * line.unitPriceCents) /
              totalQty
          )
        : existing.unitPriceCents;
    map.set(key, {
      ...existing,
      quantity: totalQty,
      unitPriceCents: weighted,
      description: existing.description,
    });
  }
  return sortQuoteLines([...map.values()], "kind");
}

export function isQuoteEditable(quote: Quote): boolean {
  return quote.status === "draft";
}

export function assertQuoteEditable(quote: Quote): void {
  if (!isQuoteEditable(quote)) {
    throw new Error(`Quote ${quote.number} is not editable in status ${quote.status}`);
  }
}
