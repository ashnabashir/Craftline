import type {
  BomLine,
  CurrencyCode,
  Invoice,
  InvoiceLine,
  Job,
  Material,
  Money,
  Quote,
  QuoteLine,
  TimeEntry,
} from "@/domain/types";
import {
  DEFAULT_WASTE_BPS,
  MAX_BOM_WASTE_BPS,
  MAX_DISCOUNT_BPS,
  MAX_MARKUP_BPS,
  volumeDiscountBpsForQty,
} from "@/domain/constants";
import { applyBps, marginBps, money, sumCents, withMarkup, withTax } from "@/lib/money";

export interface BomLineCost {
  lineId: string;
  materialId: string;
  quantity: number;
  wasteFactorBps: number;
  effectiveQty: number;
  unitCostCents: number;
  extendedCostCents: number;
  sellUnitCents: number;
  extendedSellCents: number;
}

export interface BomCostSummary {
  lines: BomLineCost[];
  materialCostCents: number;
  materialSellCents: number;
  lineCount: number;
  missingMaterials: string[];
}

export interface LaborCostBreakdown {
  estimatedHours: number;
  actualHours: number;
  billableHours: number;
  rateCents: number;
  estimatedLaborCents: number;
  actualLaborCents: number;
  billableLaborCents: number;
  varianceHours: number;
  varianceCents: number;
}

export interface MarkupResult {
  costCents: number;
  markupBps: number;
  markupCents: number;
  priceCents: number;
}

export interface QuoteTotals {
  laborCents: number;
  materialCents: number;
  otherCents: number;
  subtotalBeforeDiscountCents: number;
  discountBps: number;
  discountCents: number;
  subtotalCents: number;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
  lineCount: number;
}

export interface InvoiceTotals {
  laborCents: number;
  materialCents: number;
  depositCents: number;
  otherCents: number;
  subtotalCents: number;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
  lineCount: number;
}

export interface JobProfitEstimate {
  jobId: string;
  materialCostCents: number;
  laborCostCents: number;
  totalCostCents: number;
  revenueCents: number;
  grossProfitCents: number;
  marginBps: number;
  breakEvenHours: number;
  hoursRemainingToBreakEven: number;
  isProfitable: boolean;
}

export interface LandedCostInput {
  unitCostCents: number;
  quantity: number;
  freightCents?: number;
  dutyBps?: number;
  handlingCents?: number;
  insuranceCents?: number;
  otherFeesCents?: number;
}

export interface LandedCostResult {
  merchandiseCents: number;
  freightCents: number;
  dutyCents: number;
  handlingCents: number;
  insuranceCents: number;
  otherFeesCents: number;
  totalLandedCents: number;
  landedUnitCents: number;
  quantity: number;
}

export interface VolumeDiscountResult {
  quantity: number;
  listUnitCents: number;
  discountBps: number;
  discountUnitCents: number;
  unitCents: number;
  extendedCents: number;
  savingsCents: number;
}

export interface CostSensitivity {
  baseCostCents: number;
  basePriceCents: number;
  wasteDeltaBps: number;
  laborDeltaHours: number;
  markupDeltaBps: number;
  projectedCostCents: number;
  projectedPriceCents: number;
  projectedMarginBps: number;
  costDeltaCents: number;
  priceDeltaCents: number;
}

function clampNonNegative(n: number): number {
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

function clampBpsLocal(bps: number, max: number): number {
  if (!Number.isFinite(bps)) return 0;
  return Math.max(0, Math.min(Math.round(bps), max));
}

export function effectiveBomQuantity(quantity: number, wasteFactorBps: number): number {
  const qty = clampNonNegative(quantity);
  const waste = clampBpsLocal(wasteFactorBps, MAX_BOM_WASTE_BPS);
  return Math.round(qty * (10_000 + waste)) / 10_000;
}

export function resolveBomUnitCost(
  line: BomLine,
  material?: Material | null,
  preferSnapshot = true
): number {
  if (preferSnapshot && Number.isFinite(line.unitCostSnapshotCents) && line.unitCostSnapshotCents >= 0) {
    return Math.round(line.unitCostSnapshotCents);
  }
  if (material && Number.isFinite(material.unitCostCents)) {
    return Math.round(Math.max(0, material.unitCostCents));
  }
  return Math.round(Math.max(0, line.unitCostSnapshotCents || 0));
}

export function resolveBomSellUnit(material?: Material | null, unitCostCents = 0, markupBps = 0): number {
  if (material && material.sellPriceCents > 0) {
    return Math.round(material.sellPriceCents);
  }
  return withMarkup(unitCostCents, clampBpsLocal(markupBps, MAX_MARKUP_BPS));
}

export function costBomLine(
  line: BomLine,
  material?: Material | null,
  opts?: { markupBps?: number; preferSnapshot?: boolean }
): BomLineCost {
  const waste = clampBpsLocal(
    Number.isFinite(line.wasteFactorBps) ? line.wasteFactorBps : DEFAULT_WASTE_BPS,
    MAX_BOM_WASTE_BPS
  );
  const quantity = clampNonNegative(line.quantity);
  const effectiveQty = effectiveBomQuantity(quantity, waste);
  const unitCostCents = resolveBomUnitCost(line, material, opts?.preferSnapshot !== false);
  const sellUnitCents = resolveBomSellUnit(material, unitCostCents, opts?.markupBps ?? 0);
  return {
    lineId: line.id,
    materialId: line.materialId,
    quantity,
    wasteFactorBps: waste,
    effectiveQty,
    unitCostCents,
    extendedCostCents: Math.round(effectiveQty * unitCostCents),
    sellUnitCents,
    extendedSellCents: Math.round(effectiveQty * sellUnitCents),
  };
}

export function costBom(
  bom: BomLine[],
  materialsById: Map<string, Material> | Record<string, Material>,
  opts?: { markupBps?: number; preferSnapshot?: boolean }
): BomCostSummary {
  const lookup = (id: string): Material | undefined => {
    if (materialsById instanceof Map) return materialsById.get(id);
    return materialsById[id];
  };

  const lines: BomLineCost[] = [];
  const missingMaterials: string[] = [];

  for (const line of bom ?? []) {
    if (!line || !line.materialId) continue;
    const material = lookup(line.materialId);
    if (!material) missingMaterials.push(line.materialId);
    lines.push(costBomLine(line, material, opts));
  }

  return {
    lines,
    materialCostCents: sumCents(lines.map((l) => l.extendedCostCents)),
    materialSellCents: sumCents(lines.map((l) => l.extendedSellCents)),
    lineCount: lines.length,
    missingMaterials: [...new Set(missingMaterials)],
  };
}

export function applyWasteFactor(quantity: number, wasteFactorBps: number): {
  baseQty: number;
  wasteQty: number;
  totalQty: number;
  wasteFactorBps: number;
} {
  const baseQty = clampNonNegative(quantity);
  const waste = clampBpsLocal(wasteFactorBps, MAX_BOM_WASTE_BPS);
  const totalQty = effectiveBomQuantity(baseQty, waste);
  return {
    baseQty,
    wasteQty: Math.round((totalQty - baseQty) * 10_000) / 10_000,
    totalQty,
    wasteFactorBps: waste,
  };
}

export function suggestWasteFactorBps(category: Material["category"] | undefined): number {
  switch (category) {
    case "hardwood":
    case "softwood":
      return 1500;
    case "plywood":
      return 1200;
    case "glass":
    case "metal":
      return 800;
    case "upholstery":
      return 1000;
    case "finish":
    case "adhesive":
    case "abrasive":
    case "consumable":
      return 500;
    case "hardware":
    case "packaging":
      return 200;
    default:
      return DEFAULT_WASTE_BPS;
  }
}

export function hoursFromMinutes(minutes: number): number {
  return clampNonNegative(minutes) / 60;
}

export function sumTimeEntryHours(entries: TimeEntry[], opts?: { billableOnly?: boolean }): number {
  let minutes = 0;
  for (const entry of entries ?? []) {
    if (opts?.billableOnly && !entry.billable) continue;
    minutes += clampNonNegative(entry.minutes);
  }
  return Math.round(hoursFromMinutes(minutes) * 100) / 100;
}

export function laborCostFromHours(hours: number, rateCents: number): number {
  return Math.round(clampNonNegative(hours) * clampNonNegative(rateCents));
}

export function laborCostFromEntries(
  entries: TimeEntry[],
  fallbackRateCents?: number
): { hours: number; costCents: number; billableHours: number; billableCents: number } {
  let minutes = 0;
  let billableMinutes = 0;
  let costCents = 0;
  let billableCents = 0;

  for (const entry of entries ?? []) {
    const mins = clampNonNegative(entry.minutes);
    const rate =
      entry.hourlyRateCents > 0
        ? entry.hourlyRateCents
        : clampNonNegative(fallbackRateCents ?? 0);
    const cost = Math.round((mins / 60) * rate);
    minutes += mins;
    costCents += cost;
    if (entry.billable) {
      billableMinutes += mins;
      billableCents += cost;
    }
  }

  return {
    hours: Math.round(hoursFromMinutes(minutes) * 100) / 100,
    costCents,
    billableHours: Math.round(hoursFromMinutes(billableMinutes) * 100) / 100,
    billableCents,
  };
}

export function computeLaborBreakdown(
  job: Pick<Job, "estimatedHours" | "laborRateCents" | "stages">,
  timeEntries: TimeEntry[] = []
): LaborCostBreakdown {
  const rateCents = clampNonNegative(job.laborRateCents);
  const stageEstimated = (job.stages ?? []).reduce(
    (sum, s) => sum + clampNonNegative(s.estimatedHours),
    0
  );
  const stageActual = (job.stages ?? []).reduce(
    (sum, s) => sum + clampNonNegative(s.actualHours),
    0
  );
  const estimatedHours =
    job.estimatedHours > 0
      ? clampNonNegative(job.estimatedHours)
      : Math.round(stageEstimated * 100) / 100;

  const fromEntries = laborCostFromEntries(timeEntries, rateCents);
  const actualHours =
    fromEntries.hours > 0
      ? fromEntries.hours
      : Math.round(stageActual * 100) / 100;

  const estimatedLaborCents = laborCostFromHours(estimatedHours, rateCents);
  const actualLaborCents =
    fromEntries.costCents > 0
      ? fromEntries.costCents
      : laborCostFromHours(actualHours, rateCents);
  const billableLaborCents =
    fromEntries.billableCents > 0
      ? fromEntries.billableCents
      : laborCostFromHours(fromEntries.billableHours || actualHours, rateCents);

  return {
    estimatedHours,
    actualHours,
    billableHours: fromEntries.billableHours || actualHours,
    rateCents,
    estimatedLaborCents,
    actualLaborCents,
    billableLaborCents,
    varianceHours: Math.round((actualHours - estimatedHours) * 100) / 100,
    varianceCents: actualLaborCents - estimatedLaborCents,
  };
}

export function computeMarkup(costCents: number, markupBps: number): MarkupResult {
  const cost = Math.round(clampNonNegative(costCents));
  const bps = clampBpsLocal(markupBps, MAX_MARKUP_BPS);
  const markupCents = applyBps(cost, bps);
  return {
    costCents: cost,
    markupBps: bps,
    markupCents,
    priceCents: cost + markupCents,
  };
}

export function priceFromMarginTarget(costCents: number, targetMarginBps: number): number {
  const cost = clampNonNegative(costCents);
  const margin = clampBpsLocal(targetMarginBps, 9_999);
  if (margin >= 10_000) return cost;
  const denominator = 10_000 - margin;
  if (denominator <= 0) return cost;
  return Math.round((cost * 10_000) / denominator);
}

export function markupBpsFromPrices(costCents: number, priceCents: number): number {
  const cost = clampNonNegative(costCents);
  if (cost <= 0) return 0;
  return Math.round(((clampNonNegative(priceCents) - cost) / cost) * 10_000);
}

export function quoteLineExtendedCents(line: QuoteLine): number {
  return Math.round(clampNonNegative(line.quantity) * clampNonNegative(line.unitPriceCents));
}

export function sumQuoteLinesByKind(lines: QuoteLine[]): {
  laborCents: number;
  materialCents: number;
  otherCents: number;
} {
  let laborCents = 0;
  let materialCents = 0;
  let otherCents = 0;
  for (const line of lines ?? []) {
    const ext = quoteLineExtendedCents(line);
    if (line.kind === "labor") laborCents += ext;
    else if (line.kind === "material") materialCents += ext;
    else otherCents += ext;
  }
  return { laborCents, materialCents, otherCents };
}

export function computeQuoteTotals(
  quote: Pick<Quote, "lines" | "discountBps" | "taxRateBps">
): QuoteTotals {
  const byKind = sumQuoteLinesByKind(quote.lines ?? []);
  const subtotalBeforeDiscountCents =
    byKind.laborCents + byKind.materialCents + byKind.otherCents;
  const discountBps = clampBpsLocal(quote.discountBps, MAX_DISCOUNT_BPS);
  const discountCents = applyBps(subtotalBeforeDiscountCents, discountBps);
  const subtotalCents = Math.max(0, subtotalBeforeDiscountCents - discountCents);
  const taxed = withTax(subtotalCents, clampBpsLocal(quote.taxRateBps, 10_000));

  return {
    laborCents: byKind.laborCents,
    materialCents: byKind.materialCents,
    otherCents: byKind.otherCents,
    subtotalBeforeDiscountCents,
    discountBps,
    discountCents,
    subtotalCents: taxed.subtotalCents,
    taxRateBps: clampBpsLocal(quote.taxRateBps, 10_000),
    taxCents: taxed.taxCents,
    totalCents: taxed.totalCents,
    lineCount: (quote.lines ?? []).length,
  };
}

export function invoiceLineExtendedCents(line: InvoiceLine): number {
  const qty = clampNonNegative(line.quantity);
  const unit = Number.isFinite(line.unitPriceCents) ? line.unitPriceCents : 0;
  return Math.round(qty * unit);
}

export function sumInvoiceLinesByKind(lines: InvoiceLine[]): {
  laborCents: number;
  materialCents: number;
  depositCents: number;
  otherCents: number;
} {
  let laborCents = 0;
  let materialCents = 0;
  let depositCents = 0;
  let otherCents = 0;
  for (const line of lines ?? []) {
    const ext = invoiceLineExtendedCents(line);
    if (line.kind === "labor") laborCents += ext;
    else if (line.kind === "material") materialCents += ext;
    else if (line.kind === "deposit") depositCents += ext;
    else otherCents += ext;
  }
  return { laborCents, materialCents, depositCents, otherCents };
}

export function computeInvoiceTotals(
  invoice: Pick<Invoice, "lines" | "taxRateBps">
): InvoiceTotals {
  const byKind = sumInvoiceLinesByKind(invoice.lines ?? []);
  const subtotalBeforeTax =
    byKind.laborCents + byKind.materialCents + byKind.depositCents + byKind.otherCents;
  const taxRateBps = clampBpsLocal(invoice.taxRateBps, 10_000);
  const taxableSubtotal = Math.max(
    0,
    byKind.laborCents + byKind.materialCents + byKind.otherCents
  );
  const taxCents = applyBps(taxableSubtotal, taxRateBps);
  return {
    laborCents: byKind.laborCents,
    materialCents: byKind.materialCents,
    depositCents: byKind.depositCents,
    otherCents: byKind.otherCents,
    subtotalCents: subtotalBeforeTax,
    taxRateBps,
    taxCents,
    totalCents: subtotalBeforeTax + taxCents,
    lineCount: (invoice.lines ?? []).length,
  };
}

export function estimateJobRevenue(
  job: Job,
  materialsById: Map<string, Material> | Record<string, Material>,
  opts?: { useBillableLabor?: boolean; timeEntries?: TimeEntry[] }
): number {
  const bom = costBom(job.bom ?? [], materialsById, { markupBps: job.markupBps });
  const labor = computeLaborBreakdown(job, opts?.timeEntries ?? []);
  const laborCents = opts?.useBillableLabor
    ? labor.billableLaborCents
    : labor.estimatedLaborCents;
  const materialRevenue = bom.materialSellCents;
  const markedLabor = withMarkup(laborCents, 0);
  return markedLabor + materialRevenue;
}

export function estimateJobCosts(
  job: Job,
  materialsById: Map<string, Material> | Record<string, Material>,
  timeEntries: TimeEntry[] = []
): { materialCostCents: number; laborCostCents: number; totalCostCents: number } {
  const bom = costBom(job.bom ?? [], materialsById, { preferSnapshot: true });
  const labor = computeLaborBreakdown(job, timeEntries);
  const laborCostCents =
    labor.actualLaborCents > 0 ? labor.actualLaborCents : labor.estimatedLaborCents;
  return {
    materialCostCents: bom.materialCostCents,
    laborCostCents,
    totalCostCents: bom.materialCostCents + laborCostCents,
  };
}

export function estimateJobProfit(
  job: Job,
  materialsById: Map<string, Material> | Record<string, Material>,
  opts?: {
    timeEntries?: TimeEntry[];
    revenueCents?: number;
    currency?: CurrencyCode;
  }
): JobProfitEstimate {
  const costs = estimateJobCosts(job, materialsById, opts?.timeEntries ?? []);
  const revenueCents =
    opts?.revenueCents != null
      ? clampNonNegative(opts.revenueCents)
      : estimateJobRevenue(job, materialsById, {
          timeEntries: opts?.timeEntries,
          useBillableLabor: true,
        });
  const grossProfitCents = revenueCents - costs.totalCostCents;
  const rate = clampNonNegative(job.laborRateCents);

  const labor = computeLaborBreakdown(job, opts?.timeEntries ?? []);
  const contributionPerHour = rate;
  const hoursToCoverMaterials =
    contributionPerHour > 0 ? costs.materialCostCents / contributionPerHour : 0;
  const breakEven =
    contributionPerHour > 0
      ? Math.round((hoursToCoverMaterials + labor.estimatedHours) * 100) / 100
      : labor.estimatedHours;

  return {
    jobId: job.id,
    materialCostCents: costs.materialCostCents,
    laborCostCents: costs.laborCostCents,
    totalCostCents: costs.totalCostCents,
    revenueCents,
    grossProfitCents,
    marginBps: marginBps(revenueCents, costs.totalCostCents),
    breakEvenHours: breakEven,
    hoursRemainingToBreakEven: Math.max(
      0,
      Math.round((breakEven - labor.actualHours) * 100) / 100
    ),
    isProfitable: grossProfitCents > 0,
  };
}

export function breakEvenHours(
  fixedCostCents: number,
  hourlyContributionCents: number
): number {
  const fixed = clampNonNegative(fixedCostCents);
  const contrib = hourlyContributionCents;
  if (!Number.isFinite(contrib) || contrib <= 0) return Number.POSITIVE_INFINITY;
  return Math.round((fixed / contrib) * 100) / 100;
}

export function breakEvenUnits(
  fixedCostCents: number,
  unitPriceCents: number,
  unitVariableCostCents: number
): number {
  const contribution = unitPriceCents - unitVariableCostCents;
  if (contribution <= 0) return Number.POSITIVE_INFINITY;
  return Math.ceil(clampNonNegative(fixedCostCents) / contribution);
}

export function computeLandedCost(input: LandedCostInput): LandedCostResult {
  const quantity = clampNonNegative(input.quantity) || 1;
  const merchandiseCents = Math.round(
    clampNonNegative(input.unitCostCents) * quantity
  );
  const freightCents = clampNonNegative(input.freightCents ?? 0);
  const dutyCents = applyBps(merchandiseCents, clampBpsLocal(input.dutyBps ?? 0, 10_000));
  const handlingCents = clampNonNegative(input.handlingCents ?? 0);
  const insuranceCents = clampNonNegative(input.insuranceCents ?? 0);
  const otherFeesCents = clampNonNegative(input.otherFeesCents ?? 0);
  const totalLandedCents =
    merchandiseCents + freightCents + dutyCents + handlingCents + insuranceCents + otherFeesCents;

  return {
    merchandiseCents,
    freightCents,
    dutyCents,
    handlingCents,
    insuranceCents,
    otherFeesCents,
    totalLandedCents,
    landedUnitCents: Math.round(totalLandedCents / quantity),
    quantity,
  };
}

export function applyVolumeDiscount(
  quantity: number,
  listUnitCents: number,
  customDiscountBps?: number
): VolumeDiscountResult {
  const qty = clampNonNegative(quantity);
  const list = clampNonNegative(listUnitCents);
  const discountBps =
    customDiscountBps != null
      ? clampBpsLocal(customDiscountBps, MAX_DISCOUNT_BPS)
      : volumeDiscountBpsForQty(qty);
  const discountUnitCents = applyBps(list, discountBps);
  const unitCents = Math.max(0, list - discountUnitCents);
  const extendedCents = Math.round(unitCents * qty);
  return {
    quantity: qty,
    listUnitCents: list,
    discountBps,
    discountUnitCents,
    unitCents,
    extendedCents,
    savingsCents: Math.round(discountUnitCents * qty),
  };
}

export function blendUnitCost(
  existingQty: number,
  existingUnitCostCents: number,
  incomingQty: number,
  incomingUnitCostCents: number
): number {
  const eq = clampNonNegative(existingQty);
  const iq = clampNonNegative(incomingQty);
  if (eq + iq <= 0) return clampNonNegative(incomingUnitCostCents);
  const total =
    eq * clampNonNegative(existingUnitCostCents) +
    iq * clampNonNegative(incomingUnitCostCents);
  return Math.round(total / (eq + iq));
}

export function allocateSharedCost(
  totalCents: number,
  weights: number[]
): number[] {
  const total = Math.round(totalCents);
  if (weights.length === 0) return [];
  const safeWeights = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 0));
  const weightSum = safeWeights.reduce((a, b) => a + b, 0);
  if (weightSum <= 0) {
    const even = Math.floor(total / weights.length);
    const result = weights.map(() => even);
    result[0] += total - even * weights.length;
    return result;
  }
  const raw = safeWeights.map((w) => (total * w) / weightSum);
  const floored = raw.map((n) => Math.floor(n));
  let remainder = total - floored.reduce((a, b) => a + b, 0);
  const order = raw
    .map((n, i) => ({ i, frac: n - Math.floor(n) }))
    .sort((a, b) => b.frac - a.frac);
  const result = [...floored];
  for (const item of order) {
    if (remainder <= 0) break;
    result[item.i] += 1;
    remainder -= 1;
  }
  return result;
}

export function rollupJobCostMoney(
  job: Job,
  materialsById: Map<string, Material> | Record<string, Material>,
  currency: CurrencyCode,
  timeEntries: TimeEntry[] = []
): { cost: Money; revenue: Money; profit: Money; marginBps: number } {
  const profit = estimateJobProfit(job, materialsById, { timeEntries });
  return {
    cost: money(profit.totalCostCents, currency),
    revenue: money(profit.revenueCents, currency),
    profit: money(profit.grossProfitCents, currency),
    marginBps: profit.marginBps,
  };
}

export function analyzeCostSensitivity(input: {
  materialCostCents: number;
  laborHours: number;
  laborRateCents: number;
  markupBps: number;
  wasteDeltaBps?: number;
  laborDeltaHours?: number;
  markupDeltaBps?: number;
}): CostSensitivity {
  const material = clampNonNegative(input.materialCostCents);
  const hours = clampNonNegative(input.laborHours);
  const rate = clampNonNegative(input.laborRateCents);
  const markup = clampBpsLocal(input.markupBps, MAX_MARKUP_BPS);
  const baseLabor = laborCostFromHours(hours, rate);
  const baseCost = material + baseLabor;
  const basePrice = withMarkup(baseCost, markup);

  const wasteDelta = input.wasteDeltaBps ?? 0;
  const laborDelta = input.laborDeltaHours ?? 0;
  const markupDelta = input.markupDeltaBps ?? 0;

  const materialAdj = material + applyBps(material, wasteDelta);
  const laborAdj = laborCostFromHours(Math.max(0, hours + laborDelta), rate);
  const projectedCost = materialAdj + laborAdj;
  const projectedPrice = withMarkup(
    projectedCost,
    clampBpsLocal(markup + markupDelta, MAX_MARKUP_BPS)
  );

  return {
    baseCostCents: baseCost,
    basePriceCents: basePrice,
    wasteDeltaBps: wasteDelta,
    laborDeltaHours: laborDelta,
    markupDeltaBps: markupDelta,
    projectedCostCents: projectedCost,
    projectedPriceCents: projectedPrice,
    projectedMarginBps: marginBps(projectedPrice, projectedCost),
    costDeltaCents: projectedCost - baseCost,
    priceDeltaCents: projectedPrice - basePrice,
  };
}

export function compareQuoteToActual(
  quote: Quote,
  job: Job,
  materialsById: Map<string, Material> | Record<string, Material>,
  timeEntries: TimeEntry[] = []
): {
  quotedTotalCents: number;
  actualCostCents: number;
  varianceCents: number;
  varianceBps: number;
  laborQuotedCents: number;
  laborActualCents: number;
  materialQuotedCents: number;
  materialActualCents: number;
} {
  const quoted = computeQuoteTotals(quote);
  const costs = estimateJobCosts(job, materialsById, timeEntries);
  const labor = computeLaborBreakdown(job, timeEntries);
  const varianceCents = quoted.totalCents - costs.totalCostCents;
  const varianceBps =
    quoted.totalCents > 0
      ? Math.round((varianceCents / quoted.totalCents) * 10_000)
      : 0;

  return {
    quotedTotalCents: quoted.totalCents,
    actualCostCents: costs.totalCostCents,
    varianceCents,
    varianceBps,
    laborQuotedCents: quoted.laborCents,
    laborActualCents: labor.actualLaborCents,
    materialQuotedCents: quoted.materialCents,
    materialActualCents: costs.materialCostCents,
  };
}

export function prorateDiscountAcrossLines(
  lines: QuoteLine[],
  discountBps: number
): Array<QuoteLine & { discountedUnitPriceCents: number; discountedExtendedCents: number }> {
  const bps = clampBpsLocal(discountBps, MAX_DISCOUNT_BPS);
  return (lines ?? []).map((line) => {
    const unit = clampNonNegative(line.unitPriceCents);
    const discountedUnitPriceCents = Math.max(0, unit - applyBps(unit, bps));
    return {
      ...line,
      discountedUnitPriceCents,
      discountedExtendedCents: Math.round(
        discountedUnitPriceCents * clampNonNegative(line.quantity)
      ),
    };
  });
}

export function minimumSellPrice(
  unitCostCents: number,
  opts?: { markupBps?: number; floorCents?: number; roundTo?: number }
): number {
  const marked = withMarkup(
    clampNonNegative(unitCostCents),
    clampBpsLocal(opts?.markupBps ?? 0, MAX_MARKUP_BPS)
  );
  const floor = clampNonNegative(opts?.floorCents ?? 0);
  let price = Math.max(marked, floor);
  const roundTo = opts?.roundTo && opts.roundTo > 0 ? opts.roundTo : 0;
  if (roundTo > 0) {
    price = Math.ceil(price / roundTo) * roundTo;
  }
  return price;
}

export function bomCoverageRatio(
  bom: BomLine[],
  materialsById: Map<string, Material> | Record<string, Material>
): { covered: number; total: number; ratioBps: number; shortfalls: Array<{ materialId: string; needed: number; available: number }> } {
  const lookup = (id: string): Material | undefined => {
    if (materialsById instanceof Map) return materialsById.get(id);
    return materialsById[id];
  };
  const shortfalls: Array<{ materialId: string; needed: number; available: number }> = [];
  let covered = 0;
  let total = 0;
  for (const line of bom ?? []) {
    const needed = effectiveBomQuantity(line.quantity, line.wasteFactorBps);
    total += needed;
    const mat = lookup(line.materialId);
    const available = mat ? Math.max(0, mat.onHand - mat.reserved) : 0;
    if (available >= needed) covered += needed;
    else {
      covered += available;
      shortfalls.push({ materialId: line.materialId, needed, available });
    }
  }
  return {
    covered: Math.round(covered * 1000) / 1000,
    total: Math.round(total * 1000) / 1000,
    ratioBps: total > 0 ? Math.round((covered / total) * 10_000) : 10_000,
    shortfalls,
  };
}

export function estimateShopOverheadPerHour(
  monthlyOverheadCents: number,
  productiveHoursPerMonth: number
): number {
  const hours = clampNonNegative(productiveHoursPerMonth);
  if (hours <= 0) return 0;
  return Math.round(clampNonNegative(monthlyOverheadCents) / hours);
}

export function fullyBurdenedLaborRate(
  baseRateCents: number,
  overheadPerHourCents: number,
  burdenBps = 0
): number {
  const base = clampNonNegative(baseRateCents) + clampNonNegative(overheadPerHourCents);
  return base + applyBps(base, clampBpsLocal(burdenBps, MAX_MARKUP_BPS));
}

export function snapshotBomCosts(
  bom: BomLine[],
  materialsById: Map<string, Material> | Record<string, Material>
): BomLine[] {
  const lookup = (id: string): Material | undefined => {
    if (materialsById instanceof Map) return materialsById.get(id);
    return materialsById[id];
  };
  return (bom ?? []).map((line) => {
    const mat = lookup(line.materialId);
    return {
      ...line,
      unitCostSnapshotCents: mat
        ? Math.round(Math.max(0, mat.unitCostCents))
        : Math.round(Math.max(0, line.unitCostSnapshotCents)),
    };
  });
}

export function totalWasteCostCents(summary: BomCostSummary): number {
  return sumCents(
    summary.lines.map((line) => {
      if (line.quantity <= 0) return 0;
      const wasteQty = line.effectiveQty - line.quantity;
      return Math.round(wasteQty * line.unitCostCents);
    })
  );
}

export function normalizeQuoteDiscount(
  subtotalCents: number,
  discountCents: number
): { discountBps: number; discountCents: number; subtotalCents: number } {
  const sub = clampNonNegative(subtotalCents);
  const disc = Math.min(clampNonNegative(discountCents), sub);
  const discountBps = sub > 0 ? Math.round((disc / sub) * 10_000) : 0;
  return {
    discountBps: clampBpsLocal(discountBps, MAX_DISCOUNT_BPS),
    discountCents: disc,
    subtotalCents: sub - disc,
  };
}

export function jobCostPerStage(
  job: Job,
  materialsById: Map<string, Material> | Record<string, Material>
): Array<{
  stageId: string;
  name: string;
  estimatedHours: number;
  laborCostCents: number;
  shareOfMaterialCents: number;
  totalAllocatedCents: number;
}> {
  const bom = costBom(job.bom ?? [], materialsById);
  const stages = [...(job.stages ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const weights = stages.map((s) => clampNonNegative(s.estimatedHours));
  const materialShares = allocateSharedCost(bom.materialCostCents, weights);
  const rate = clampNonNegative(job.laborRateCents);

  return stages.map((stage, i) => {
    const hours = clampNonNegative(stage.estimatedHours);
    const laborCostCents = laborCostFromHours(hours, rate);
    const shareOfMaterialCents = materialShares[i] ?? 0;
    return {
      stageId: stage.id,
      name: stage.name,
      estimatedHours: hours,
      laborCostCents,
      shareOfMaterialCents,
      totalAllocatedCents: laborCostCents + shareOfMaterialCents,
    };
  });
}

export function recommendMarkupBps(input: {
  category?: Material["category"];
  competitivePriceCents?: number;
  unitCostCents: number;
  targetMarginBps?: number;
  defaultMarkupBps: number;
}): number {
  if (
    input.competitivePriceCents != null &&
    input.competitivePriceCents > 0 &&
    input.unitCostCents > 0
  ) {
    return clampBpsLocal(
      markupBpsFromPrices(input.unitCostCents, input.competitivePriceCents),
      MAX_MARKUP_BPS
    );
  }
  if (input.targetMarginBps != null) {
    const price = priceFromMarginTarget(input.unitCostCents, input.targetMarginBps);
    return clampBpsLocal(
      markupBpsFromPrices(input.unitCostCents, price),
      MAX_MARKUP_BPS
    );
  }
  switch (input.category) {
    case "hardware":
      return Math.max(input.defaultMarkupBps, 3500);
    case "finish":
      return Math.max(input.defaultMarkupBps, 4000);
    case "hardwood":
    case "softwood":
    case "plywood":
      return Math.max(input.defaultMarkupBps, 2000);
    default:
      return clampBpsLocal(input.defaultMarkupBps, MAX_MARKUP_BPS);
  }
}

/** Compatibility aliases for app UI + reporting modules. */
export function quoteLineTotalCents(line: QuoteLine): number {
  return quoteLineExtendedCents(line);
}

export function quoteTotals(quote: Pick<Quote, "lines" | "discountBps" | "taxRateBps">) {
  return computeQuoteTotals(quote);
}

export function invoiceLineTotalCents(line: InvoiceLine): number {
  return invoiceLineExtendedCents(line);
}

export function invoiceTotals(invoice: Pick<Invoice, "lines" | "taxRateBps">) {
  return computeInvoiceTotals(invoice);
}

export function bomLineEffectiveQty(line: BomLine): number {
  return effectiveBomQuantity(line.quantity, line.wasteFactorBps);
}

export function bomLineCostCents(line: BomLine, material?: Material | null): number {
  return costBomLine(line, material).extendedCostCents;
}

export function jobTotalCostCents(
  job: Job,
  timeEntries: TimeEntry[],
  _opts?: { preferActualLabor?: boolean },
  materialsById: Map<string, Material> | Record<string, Material> = {}
): { materialCents: number; laborCents: number; totalCents: number } {
  const costs = estimateJobCosts(job, materialsById, timeEntries);
  return {
    materialCents: costs.materialCostCents,
    laborCents: costs.laborCostCents,
    totalCents: costs.totalCostCents,
  };
}

export function jobSuggestedPriceCents(
  job: Job,
  timeEntries: TimeEntry[] = [],
  materialsById: Map<string, Material> | Record<string, Material> = {}
): {
  costCents: number;
  markupBps: number;
  priceBeforeTaxCents: number;
} {
  const costs = estimateJobCosts(job, materialsById, timeEntries);
  const priceBeforeTaxCents = withMarkup(costs.totalCostCents, job.markupBps);
  return {
    costCents: costs.totalCostCents,
    markupBps: job.markupBps,
    priceBeforeTaxCents,
  };
}
