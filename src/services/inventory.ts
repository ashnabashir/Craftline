import type {
  BomLine,
  Material,
  MaterialCategory,
  PurchaseOrder,
  PurchaseOrderLine,
} from "@/domain/types";
import {
  ABC_A_CUMULATIVE_BPS,
  ABC_B_CUMULATIVE_BPS,
  CRITICAL_STOCK_RATIO,
  LOW_STOCK_THRESHOLD_RATIO,
} from "@/domain/constants";
import { effectiveBomQuantity, blendUnitCost, costBom } from "@/services/costing";
import { daysUntil, todayISO } from "@/lib/dates";
import { sumCents } from "@/lib/money";
import { parseISO, differenceInCalendarDays, isValid } from "date-fns";

export type AbcClass = "A" | "B" | "C";

export interface StockPosition {
  materialId: string;
  onHand: number;
  reserved: number;
  available: number;
  reorderPoint: number;
  reorderQty: number;
  isLow: boolean;
  isCritical: boolean;
  isOut: boolean;
}

export interface ReserveResult {
  ok: boolean;
  materialId: string;
  requested: number;
  reserved: number;
  availableBefore: number;
  availableAfter: number;
  reason?: string;
  material?: Material;
}

export interface ReleaseResult {
  ok: boolean;
  materialId: string;
  requested: number;
  released: number;
  reservedAfter: number;
  reason?: string;
  material?: Material;
}

export interface ReorderSuggestion {
  materialId: string;
  sku: string;
  name: string;
  category: MaterialCategory;
  available: number;
  reorderPoint: number;
  suggestedQty: number;
  estimatedCostCents: number;
  supplierId?: string;
  urgency: "critical" | "low" | "watch";
  daysOfCover: number | null;
}

export interface StockValuationLine {
  materialId: string;
  sku: string;
  name: string;
  category: MaterialCategory;
  onHand: number;
  reserved: number;
  available: number;
  unitCostCents: number;
  onHandValueCents: number;
  reservedValueCents: number;
  availableValueCents: number;
}

export interface StockValuation {
  lines: StockValuationLine[];
  onHandValueCents: number;
  reservedValueCents: number;
  availableValueCents: number;
  skuCount: number;
  zeroStockCount: number;
}

export interface AbcClassificationLine {
  materialId: string;
  sku: string;
  name: string;
  annualValueCents: number;
  shareBps: number;
  cumulativeBps: number;
  abcClass: AbcClass;
}

export interface ConsumptionResult {
  materialId: string;
  requested: number;
  consumed: number;
  shortfall: number;
  onHandAfter: number;
  reservedAfter: number;
  ok: boolean;
}

export interface ReceivePoResult {
  purchaseOrderId: string;
  lines: Array<{
    materialId: string;
    orderedQty: number;
    receivedQty: number;
    newOnHand: number;
    newUnitCostCents: number;
  }>;
  poStatus: PurchaseOrder["status"];
  materials: Material[];
}

export interface TransferResult {
  ok: boolean;
  materialId: string;
  fromLocation: string;
  toLocation: string;
  quantity: number;
  material?: Material;
  reason?: string;
}

export interface AgedStockLine {
  materialId: string;
  sku: string;
  name: string;
  onHand: number;
  unitCostCents: number;
  valueCents: number;
  ageDays: number;
  bucket: "0_30" | "31_90" | "91_180" | "181_365" | "365_plus" | "unknown";
}

function clampQty(n: number): number {
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

function roundQty(n: number): number {
  return Math.round(clampQty(n) * 1000) / 1000;
}

export function availableQty(material: Pick<Material, "onHand" | "reserved">): number {
  return roundQty(Math.max(0, clampQty(material.onHand) - clampQty(material.reserved)));
}

export function stockPosition(material: Material): StockPosition {
  const onHand = clampQty(material.onHand);
  const reserved = clampQty(material.reserved);
  const available = availableQty(material);
  const reorderPoint = clampQty(material.reorderPoint);
  return {
    materialId: material.id,
    onHand,
    reserved,
    available,
    reorderPoint,
    reorderQty: clampQty(material.reorderQty),
    isLow: reorderPoint > 0 && available <= reorderPoint * LOW_STOCK_THRESHOLD_RATIO,
    isCritical:
      available <= 0 ||
      (reorderPoint > 0 && available <= reorderPoint * CRITICAL_STOCK_RATIO),
    isOut: available <= 0,
  };
}

export function canReserve(
  material: Pick<Material, "onHand" | "reserved" | "isActive">,
  quantity: number
): { ok: boolean; reason?: string; available: number } {
  if (!material.isActive) {
    return { ok: false, reason: "Material is inactive", available: availableQty(material) };
  }
  const qty = clampQty(quantity);
  if (qty <= 0) {
    return { ok: false, reason: "Quantity must be positive", available: availableQty(material) };
  }
  const available = availableQty(material);
  if (available + 1e-9 < qty) {
    return { ok: false, reason: "Insufficient available quantity", available };
  }
  return { ok: true, available };
}

export function reserveMaterial(material: Material, quantity: number): ReserveResult {
  const qty = roundQty(quantity);
  const check = canReserve(material, qty);
  const availableBefore = check.available;
  if (!check.ok) {
    return {
      ok: false,
      materialId: material.id,
      requested: qty,
      reserved: 0,
      availableBefore,
      availableAfter: availableBefore,
      reason: check.reason,
    };
  }
  const next: Material = {
    ...material,
    reserved: roundQty(clampQty(material.reserved) + qty),
    updatedAt: new Date().toISOString(),
  };
  return {
    ok: true,
    materialId: material.id,
    requested: qty,
    reserved: qty,
    availableBefore,
    availableAfter: availableQty(next),
    material: next,
  };
}

export function releaseMaterial(material: Material, quantity: number): ReleaseResult {
  const qty = roundQty(quantity);
  if (qty <= 0) {
    return {
      ok: false,
      materialId: material.id,
      requested: qty,
      released: 0,
      reservedAfter: clampQty(material.reserved),
      reason: "Quantity must be positive",
    };
  }
  const currentReserved = clampQty(material.reserved);
  const released = Math.min(currentReserved, qty);
  if (released <= 0) {
    return {
      ok: false,
      materialId: material.id,
      requested: qty,
      released: 0,
      reservedAfter: currentReserved,
      reason: "Nothing reserved to release",
    };
  }
  const next: Material = {
    ...material,
    reserved: roundQty(currentReserved - released),
    updatedAt: new Date().toISOString(),
  };
  return {
    ok: true,
    materialId: material.id,
    requested: qty,
    released,
    reservedAfter: next.reserved,
    material: next,
  };
}

export function reserveBomMaterials(
  bom: BomLine[],
  materials: Material[]
): {
  ok: boolean;
  results: ReserveResult[];
  materials: Material[];
  failures: ReserveResult[];
} {
  const byId = new Map(materials.map((m) => [m.id, { ...m }]));
  const results: ReserveResult[] = [];

  for (const line of bom ?? []) {
    const needed = effectiveBomQuantity(line.quantity, line.wasteFactorBps);
    const current = byId.get(line.materialId);
    if (!current) {
      results.push({
        ok: false,
        materialId: line.materialId,
        requested: needed,
        reserved: 0,
        availableBefore: 0,
        availableAfter: 0,
        reason: "Material not found",
      });
      continue;
    }
    const result = reserveMaterial(current, needed);
    results.push(result);
    if (result.ok && result.material) {
      byId.set(line.materialId, result.material);
    }
  }

  const failures = results.filter((r) => !r.ok);
  return {
    ok: failures.length === 0,
    results,
    materials: [...byId.values()],
    failures,
  };
}

export function releaseBomMaterials(
  bom: BomLine[],
  materials: Material[]
): { results: ReleaseResult[]; materials: Material[] } {
  const byId = new Map(materials.map((m) => [m.id, { ...m }]));
  const results: ReleaseResult[] = [];

  for (const line of bom ?? []) {
    const qty = effectiveBomQuantity(line.quantity, line.wasteFactorBps);
    const current = byId.get(line.materialId);
    if (!current) {
      results.push({
        ok: false,
        materialId: line.materialId,
        requested: qty,
        released: 0,
        reservedAfter: 0,
        reason: "Material not found",
      });
      continue;
    }
    const result = releaseMaterial(current, qty);
    results.push(result);
    if (result.material) byId.set(line.materialId, result.material);
  }

  return { results, materials: [...byId.values()] };
}

export function estimateDaysOfCover(
  available: number,
  avgDailyUsage: number
): number | null {
  if (!Number.isFinite(avgDailyUsage) || avgDailyUsage <= 0) return null;
  if (available <= 0) return 0;
  return Math.round((available / avgDailyUsage) * 10) / 10;
}

export function suggestReorderQty(material: Material, opts?: {
  targetDaysOfCover?: number;
  avgDailyUsage?: number;
  openPoQty?: number;
}): number {
  const position = stockPosition(material);
  const openPo = clampQty(opts?.openPoQty ?? 0);
  const projected = position.available + openPo;

  if (opts?.targetDaysOfCover != null && opts.avgDailyUsage != null && opts.avgDailyUsage > 0) {
    const target = opts.targetDaysOfCover * opts.avgDailyUsage;
    return roundQty(Math.max(0, target - projected));
  }

  if (projected > position.reorderPoint) return 0;
  const deficit = Math.max(0, position.reorderPoint - projected);
  const base = Math.max(position.reorderQty, deficit);
  return roundQty(base);
}

export function buildReorderSuggestions(
  materials: Material[],
  opts?: {
    usageByMaterialId?: Record<string, number>;
    openPoQtyByMaterialId?: Record<string, number>;
    targetDaysOfCover?: number;
    includeWatch?: boolean;
  }
): ReorderSuggestion[] {
  const suggestions: ReorderSuggestion[] = [];

  for (const material of materials ?? []) {
    if (!material.isActive) continue;
    const position = stockPosition(material);
    const usage = opts?.usageByMaterialId?.[material.id] ?? 0;
    const openPo = opts?.openPoQtyByMaterialId?.[material.id] ?? 0;
    const suggestedQty = suggestReorderQty(material, {
      avgDailyUsage: usage,
      openPoQty: openPo,
      targetDaysOfCover: opts?.targetDaysOfCover,
    });

    const daysOfCover = estimateDaysOfCover(position.available + openPo, usage);
    let urgency: ReorderSuggestion["urgency"] | null = null;

    if (position.isCritical || position.isOut) urgency = "critical";
    else if (position.isLow || suggestedQty > 0) urgency = "low";
    else if (
      opts?.includeWatch &&
      daysOfCover != null &&
      daysOfCover < (opts.targetDaysOfCover ?? 14)
    ) {
      urgency = "watch";
    }

    if (!urgency) continue;
    if (suggestedQty <= 0 && urgency === "watch") {
      // still surface watch items
    } else if (suggestedQty <= 0 && !position.isLow && !position.isCritical) {
      continue;
    }

    const qty = suggestedQty > 0 ? suggestedQty : Math.max(position.reorderQty, 1);
    suggestions.push({
      materialId: material.id,
      sku: material.sku,
      name: material.name,
      category: material.category,
      available: position.available,
      reorderPoint: position.reorderPoint,
      suggestedQty: qty,
      estimatedCostCents: Math.round(qty * clampQty(material.unitCostCents)),
      supplierId: material.supplierId,
      urgency,
      daysOfCover,
    });
  }

  const rank = { critical: 0, low: 1, watch: 2 };
  return suggestions.sort((a, b) => {
    const u = rank[a.urgency] - rank[b.urgency];
    if (u !== 0) return u;
    return b.estimatedCostCents - a.estimatedCostCents;
  });
}

export function filterLowStock(
  materials: Material[],
  opts?: { criticalOnly?: boolean; category?: MaterialCategory; location?: string }
): Material[] {
  return (materials ?? []).filter((m) => {
    if (!m.isActive) return false;
    if (opts?.category && m.category !== opts.category) return false;
    if (opts?.location && m.location !== opts.location) return false;
    const pos = stockPosition(m);
    if (opts?.criticalOnly) return pos.isCritical;
    return pos.isLow || pos.isCritical || pos.isOut;
  });
}

export function valueStock(materials: Material[]): StockValuation {
  const lines: StockValuationLine[] = (materials ?? [])
    .filter((m) => m.isActive || m.onHand > 0 || m.reserved > 0)
    .map((m) => {
      const onHand = clampQty(m.onHand);
      const reserved = clampQty(m.reserved);
      const available = availableQty(m);
      const unit = clampQty(m.unitCostCents);
      return {
        materialId: m.id,
        sku: m.sku,
        name: m.name,
        category: m.category,
        onHand,
        reserved,
        available,
        unitCostCents: unit,
        onHandValueCents: Math.round(onHand * unit),
        reservedValueCents: Math.round(reserved * unit),
        availableValueCents: Math.round(available * unit),
      };
    });

  return {
    lines,
    onHandValueCents: sumCents(lines.map((l) => l.onHandValueCents)),
    reservedValueCents: sumCents(lines.map((l) => l.reservedValueCents)),
    availableValueCents: sumCents(lines.map((l) => l.availableValueCents)),
    skuCount: lines.length,
    zeroStockCount: lines.filter((l) => l.onHand <= 0).length,
  };
}

export function valueStockByCategory(
  materials: Material[]
): Array<{ category: MaterialCategory; onHandValueCents: number; skuCount: number }> {
  const map = new Map<MaterialCategory, { onHandValueCents: number; skuCount: number }>();
  for (const line of valueStock(materials).lines) {
    const prev = map.get(line.category) ?? { onHandValueCents: 0, skuCount: 0 };
    prev.onHandValueCents += line.onHandValueCents;
    prev.skuCount += 1;
    map.set(line.category, prev);
  }
  return [...map.entries()]
    .map(([category, v]) => ({ category, ...v }))
    .sort((a, b) => b.onHandValueCents - a.onHandValueCents);
}

export function valueStockByLocation(
  materials: Material[]
): Array<{ location: string; onHandValueCents: number; skuCount: number }> {
  const map = new Map<string, { onHandValueCents: number; skuCount: number }>();
  for (const m of materials ?? []) {
    const loc = m.location || "Unassigned";
    const prev = map.get(loc) ?? { onHandValueCents: 0, skuCount: 0 };
    prev.onHandValueCents += Math.round(clampQty(m.onHand) * clampQty(m.unitCostCents));
    prev.skuCount += 1;
    map.set(loc, prev);
  }
  return [...map.entries()]
    .map(([location, v]) => ({ location, ...v }))
    .sort((a, b) => b.onHandValueCents - a.onHandValueCents);
}

export function classifyAbc(
  materials: Material[],
  opts?: { usageQtyByMaterialId?: Record<string, number> }
): AbcClassificationLine[] {
  const rows = (materials ?? [])
    .filter((m) => m.isActive)
    .map((m) => {
      const usage = opts?.usageQtyByMaterialId?.[m.id];
      const annualQty = usage != null ? clampQty(usage) : clampQty(m.onHand);
      const annualValueCents = Math.round(annualQty * clampQty(m.unitCostCents));
      return {
        materialId: m.id,
        sku: m.sku,
        name: m.name,
        annualValueCents,
      };
    })
    .sort((a, b) => b.annualValueCents - a.annualValueCents);

  const total = sumCents(rows.map((r) => r.annualValueCents));
  let cumulative = 0;
  return rows.map((row) => {
    cumulative += row.annualValueCents;
    const shareBps = total > 0 ? Math.round((row.annualValueCents / total) * 10_000) : 0;
    const cumulativeBps = total > 0 ? Math.round((cumulative / total) * 10_000) : 10_000;
    let abcClass: AbcClass = "C";
    if (cumulativeBps <= ABC_A_CUMULATIVE_BPS) abcClass = "A";
    else if (cumulativeBps <= ABC_B_CUMULATIVE_BPS) abcClass = "B";
    return { ...row, shareBps, cumulativeBps, abcClass };
  });
}

export function filterByAbcClass(
  classification: AbcClassificationLine[],
  abcClass: AbcClass
): AbcClassificationLine[] {
  return classification.filter((c) => c.abcClass === abcClass);
}

export function consumeMaterial(
  material: Material,
  quantity: number,
  opts?: { fromReserved?: boolean }
): { result: ConsumptionResult; material: Material } {
  const qty = roundQty(quantity);
  const onHand = clampQty(material.onHand);
  const reserved = clampQty(material.reserved);
  const consumed = Math.min(onHand, qty);
  const shortfall = roundQty(qty - consumed);
  let nextReserved = reserved;
  if (opts?.fromReserved !== false) {
    nextReserved = roundQty(Math.max(0, reserved - consumed));
  }
  const next: Material = {
    ...material,
    onHand: roundQty(onHand - consumed),
    reserved: nextReserved,
    updatedAt: new Date().toISOString(),
  };
  return {
    result: {
      materialId: material.id,
      requested: qty,
      consumed,
      shortfall,
      onHandAfter: next.onHand,
      reservedAfter: next.reserved,
      ok: shortfall <= 1e-9,
    },
    material: next,
  };
}

export function consumeBom(
  bom: BomLine[],
  materials: Material[],
  opts?: { fromReserved?: boolean; stopOnShortfall?: boolean }
): {
  ok: boolean;
  results: ConsumptionResult[];
  materials: Material[];
  shortfalls: ConsumptionResult[];
} {
  const byId = new Map(materials.map((m) => [m.id, { ...m }]));
  const results: ConsumptionResult[] = [];

  for (const line of bom ?? []) {
    const needed = effectiveBomQuantity(line.quantity, line.wasteFactorBps);
    const current = byId.get(line.materialId);
    if (!current) {
      results.push({
        materialId: line.materialId,
        requested: needed,
        consumed: 0,
        shortfall: needed,
        onHandAfter: 0,
        reservedAfter: 0,
        ok: false,
      });
      if (opts?.stopOnShortfall) break;
      continue;
    }
    const { result, material } = consumeMaterial(current, needed, {
      fromReserved: opts?.fromReserved,
    });
    results.push(result);
    byId.set(line.materialId, material);
    if (!result.ok && opts?.stopOnShortfall) break;
  }

  const shortfalls = results.filter((r) => !r.ok);
  return {
    ok: shortfalls.length === 0,
    results,
    materials: [...byId.values()],
    shortfalls,
  };
}

export function receivePurchaseOrderLines(
  po: PurchaseOrder,
  materials: Material[],
  receipts: Array<{ materialId: string; quantity: number; unitCostCents?: number }>
): ReceivePoResult {
  const byId = new Map(materials.map((m) => [m.id, { ...m }]));
  const orderedByMaterial = new Map<string, PurchaseOrderLine>();
  for (const line of po.lines ?? []) {
    orderedByMaterial.set(line.materialId, line);
  }

  const receivedLines: ReceivePoResult["lines"] = [];
  const receivedQtyByMaterial = new Map<string, number>();

  for (const receipt of receipts ?? []) {
    const qty = roundQty(receipt.quantity);
    if (qty <= 0) continue;
    const material = byId.get(receipt.materialId);
    if (!material) continue;
    const poLine = orderedByMaterial.get(receipt.materialId);
    const unitCost =
      receipt.unitCostCents != null
        ? clampQty(receipt.unitCostCents)
        : poLine
          ? clampQty(poLine.unitCostCents)
          : clampQty(material.unitCostCents);

    const newUnitCost = blendUnitCost(
      material.onHand,
      material.unitCostCents,
      qty,
      unitCost
    );
    const next: Material = {
      ...material,
      onHand: roundQty(clampQty(material.onHand) + qty),
      unitCostCents: newUnitCost,
      updatedAt: new Date().toISOString(),
    };
    byId.set(material.id, next);
    receivedQtyByMaterial.set(
      material.id,
      roundQty((receivedQtyByMaterial.get(material.id) ?? 0) + qty)
    );
    receivedLines.push({
      materialId: material.id,
      orderedQty: poLine ? clampQty(poLine.quantity) : 0,
      receivedQty: qty,
      newOnHand: next.onHand,
      newUnitCostCents: newUnitCost,
    });
  }

  let allReceived = true;
  let anyReceived = receivedLines.length > 0 || po.status === "partial" || po.status === "received";
  for (const line of po.lines ?? []) {
    const got = receivedQtyByMaterial.get(line.materialId) ?? 0;
    if (got + 1e-9 < clampQty(line.quantity)) allReceived = false;
    if (got > 0) anyReceived = true;
  }

  let poStatus: PurchaseOrder["status"] = po.status;
  if (po.status !== "cancelled") {
    if (allReceived && (po.lines?.length ?? 0) > 0) poStatus = "received";
    else if (anyReceived) poStatus = "partial";
  }

  return {
    purchaseOrderId: po.id,
    lines: receivedLines,
    poStatus,
    materials: [...byId.values()],
  };
}

export function openPoQuantityByMaterial(
  purchaseOrders: PurchaseOrder[]
): Record<string, number> {
  const map: Record<string, number> = {};
  for (const po of purchaseOrders ?? []) {
    if (po.status !== "ordered" && po.status !== "partial") continue;
    for (const line of po.lines ?? []) {
      map[line.materialId] = roundQty((map[line.materialId] ?? 0) + clampQty(line.quantity));
    }
  }
  return map;
}

export function transferLocation(
  material: Material,
  toLocation: string,
  quantity?: number
): TransferResult {
  const dest = toLocation.trim();
  if (!dest) {
    return {
      ok: false,
      materialId: material.id,
      fromLocation: material.location,
      toLocation: dest,
      quantity: 0,
      reason: "Destination location is required",
    };
  }
  if (dest === material.location) {
    return {
      ok: false,
      materialId: material.id,
      fromLocation: material.location,
      toLocation: dest,
      quantity: 0,
      reason: "Material is already at that location",
    };
  }
  const qty = quantity == null ? clampQty(material.onHand) : roundQty(quantity);
  if (qty <= 0) {
    return {
      ok: false,
      materialId: material.id,
      fromLocation: material.location,
      toLocation: dest,
      quantity: qty,
      reason: "Transfer quantity must be positive",
    };
  }
  if (qty > clampQty(material.onHand) + 1e-9) {
    return {
      ok: false,
      materialId: material.id,
      fromLocation: material.location,
      toLocation: dest,
      quantity: qty,
      reason: "Cannot transfer more than on-hand quantity",
    };
  }

  // Full-bin move keeps a single location field on Material.
  if (Math.abs(qty - clampQty(material.onHand)) < 1e-9) {
    const next: Material = {
      ...material,
      location: dest,
      updatedAt: new Date().toISOString(),
    };
    return {
      ok: true,
      materialId: material.id,
      fromLocation: material.location,
      toLocation: dest,
      quantity: qty,
      material: next,
    };
  }

  return {
    ok: false,
    materialId: material.id,
    fromLocation: material.location,
    toLocation: dest,
    quantity: qty,
    reason:
      "Partial quantity transfers require split lots; move the full on-hand quantity or split the SKU",
  };
}

export function materialsAtLocation(materials: Material[], location: string): Material[] {
  const loc = location.trim().toLowerCase();
  return (materials ?? []).filter((m) => m.location.trim().toLowerCase() === loc);
}

export function groupMaterialsByLocation(
  materials: Material[]
): Record<string, Material[]> {
  const groups: Record<string, Material[]> = {};
  for (const m of materials ?? []) {
    const key = m.location || "Unassigned";
    if (!groups[key]) groups[key] = [];
    groups[key].push(m);
  }
  return groups;
}

function ageBucket(days: number): AgedStockLine["bucket"] {
  if (days <= 30) return "0_30";
  if (days <= 90) return "31_90";
  if (days <= 180) return "91_180";
  if (days <= 365) return "181_365";
  return "365_plus";
}

export function analyzeAgedStock(
  materials: Material[],
  opts?: { asOfISO?: string; lastMovementByMaterialId?: Record<string, string> }
): AgedStockLine[] {
  const asOf = opts?.asOfISO ?? todayISO();
  const asOfDate = parseISO(asOf);
  const lines: AgedStockLine[] = [];

  for (const m of materials ?? []) {
    if (clampQty(m.onHand) <= 0) continue;
    const movementISO =
      opts?.lastMovementByMaterialId?.[m.id] ?? m.updatedAt ?? m.createdAt;
    const movementDate = parseISO(movementISO.slice(0, 10));
    let ageDays = 0;
    let bucket: AgedStockLine["bucket"] = "unknown";
    if (isValid(asOfDate) && isValid(movementDate)) {
      ageDays = Math.max(0, differenceInCalendarDays(asOfDate, movementDate));
      bucket = ageBucket(ageDays);
    }
    const unit = clampQty(m.unitCostCents);
    const onHand = clampQty(m.onHand);
    lines.push({
      materialId: m.id,
      sku: m.sku,
      name: m.name,
      onHand,
      unitCostCents: unit,
      valueCents: Math.round(onHand * unit),
      ageDays,
      bucket,
    });
  }

  return lines.sort((a, b) => b.ageDays - a.ageDays || b.valueCents - a.valueCents);
}

export function summarizeAgedStock(lines: AgedStockLine[]): Record<
  AgedStockLine["bucket"],
  { count: number; valueCents: number }
> {
  const empty = (): { count: number; valueCents: number } => ({ count: 0, valueCents: 0 });
  const summary: Record<AgedStockLine["bucket"], { count: number; valueCents: number }> = {
    "0_30": empty(),
    "31_90": empty(),
    "91_180": empty(),
    "181_365": empty(),
    "365_plus": empty(),
    unknown: empty(),
  };
  for (const line of lines) {
    summary[line.bucket].count += 1;
    summary[line.bucket].valueCents += line.valueCents;
  }
  return summary;
}

export function bomDemandByMaterial(bom: BomLine[]): Record<string, number> {
  const demand: Record<string, number> = {};
  for (const line of bom ?? []) {
    const qty = effectiveBomQuantity(line.quantity, line.wasteFactorBps);
    demand[line.materialId] = roundQty((demand[line.materialId] ?? 0) + qty);
  }
  return demand;
}

export function aggregateBomDemand(
  boms: BomLine[][]
): Record<string, number> {
  const demand: Record<string, number> = {};
  for (const bom of boms) {
    const part = bomDemandByMaterial(bom);
    for (const [id, qty] of Object.entries(part)) {
      demand[id] = roundQty((demand[id] ?? 0) + qty);
    }
  }
  return demand;
}

export function nettableAvailability(
  material: Material,
  openPoQty = 0,
  inboundDays?: number,
  neededByISO?: string
): {
  availableNow: number;
  inbound: number;
  nettable: number;
  inboundCounts: boolean;
} {
  const availableNow = availableQty(material);
  const inbound = clampQty(openPoQty);
  let inboundCounts = inbound > 0;
  if (inboundCounts && inboundDays != null && neededByISO) {
    const daysNeeded = daysUntil(neededByISO);
    inboundCounts = inboundDays <= daysNeeded;
  }
  return {
    availableNow,
    inbound,
    nettable: roundQty(availableNow + (inboundCounts ? inbound : 0)),
    inboundCounts,
  };
}

export function materialsNeedingPurchaseForBom(
  bom: BomLine[],
  materials: Material[],
  openPoQtyByMaterialId: Record<string, number> = {}
): Array<{
  materialId: string;
  needed: number;
  available: number;
  openPo: number;
  shortfall: number;
  suggestedPurchaseQty: number;
}> {
  const byId = new Map(materials.map((m) => [m.id, m]));
  const demand = bomDemandByMaterial(bom);
  const rows = [];
  for (const [materialId, needed] of Object.entries(demand)) {
    const material = byId.get(materialId);
    const available = material ? availableQty(material) : 0;
    const openPo = clampQty(openPoQtyByMaterialId[materialId] ?? 0);
    const shortfall = roundQty(Math.max(0, needed - available - openPo));
    if (shortfall <= 0) continue;
    const reorderQty = material ? clampQty(material.reorderQty) : 0;
    rows.push({
      materialId,
      needed,
      available,
      openPo,
      shortfall,
      suggestedPurchaseQty: roundQty(Math.max(shortfall, reorderQty)),
    });
  }
  return rows.sort((a, b) => b.shortfall - a.shortfall);
}

export function inventoryHealthScore(materials: Material[]): {
  score: number;
  activeSkuCount: number;
  lowStockCount: number;
  outCount: number;
  overstockCount: number;
  reservedRatioBps: number;
} {
  const active = (materials ?? []).filter((m) => m.isActive);
  let low = 0;
  let out = 0;
  let over = 0;
  let onHand = 0;
  let reserved = 0;
  for (const m of active) {
    const pos = stockPosition(m);
    onHand += pos.onHand;
    reserved += pos.reserved;
    if (pos.isOut) out += 1;
    else if (pos.isLow) low += 1;
    if (pos.reorderPoint > 0 && pos.available > pos.reorderPoint * 4 && pos.reorderQty > 0) {
      over += 1;
    }
  }
  const sku = active.length || 1;
  const penalty = out * 12 + low * 6 + over * 2;
  const score = Math.max(0, Math.min(100, 100 - Math.round((penalty / sku) * 10)));
  return {
    score,
    activeSkuCount: active.length,
    lowStockCount: low,
    outCount: out,
    overstockCount: over,
    reservedRatioBps: onHand > 0 ? Math.round((reserved / onHand) * 10_000) : 0,
  };
}

export function projectConsumptionValue(
  bom: BomLine[],
  materials: Material[]
): { costCents: number; missing: string[] } {
  const map = new Map(materials.map((m) => [m.id, m]));
  const summary = costBom(bom, map, { preferSnapshot: false });
  return {
    costCents: summary.materialCostCents,
    missing: summary.missingMaterials,
  };
}

export function adjustOnHand(
  material: Material,
  delta: number,
  reason?: string
): { ok: boolean; material?: Material; reason?: string } {
  if (!Number.isFinite(delta) || delta === 0) {
    return { ok: false, reason: reason ?? "Delta must be a non-zero number" };
  }
  const nextOnHand = roundQty(clampQty(material.onHand) + delta);
  if (nextOnHand < 0) {
    return { ok: false, reason: "Adjustment would make on-hand negative" };
  }
  let reserved = clampQty(material.reserved);
  if (reserved > nextOnHand) reserved = nextOnHand;
  return {
    ok: true,
    material: {
      ...material,
      onHand: nextOnHand,
      reserved: roundQty(reserved),
      updatedAt: new Date().toISOString(),
    },
  };
}

export function findMaterialBySku(
  materials: Material[],
  sku: string
): Material | undefined {
  const needle = sku.trim().toLowerCase();
  return materials.find((m) => m.sku.trim().toLowerCase() === needle);
}

export function duplicateSkuConflicts(materials: Material[]): string[] {
  const seen = new Map<string, number>();
  for (const m of materials ?? []) {
    const key = m.sku.trim().toLowerCase();
    if (!key) continue;
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  return [...seen.entries()].filter(([, n]) => n > 1).map(([sku]) => sku);
}

/** Compatibility aliases for reporting / dashboard. */
export function isLowStock(material: Material): boolean {
  const pos = stockPosition(material);
  return pos.isLow || pos.isCritical || pos.isOut;
}

export function filterMaterials(
  materials: Material[],
  opts?: {
    query?: string;
    category?: MaterialCategory | "all";
    lowStockOnly?: boolean;
    activeOnly?: boolean;
  }
): Material[] {
  const q = (opts?.query ?? "").trim().toLowerCase();
  return (materials ?? []).filter((m) => {
    if (opts?.activeOnly && !m.isActive) return false;
    if (opts?.category && opts.category !== "all" && m.category !== opts.category) {
      return false;
    }
    if (opts?.lowStockOnly && !isLowStock(m)) return false;
    if (q) {
      const hay = `${m.name} ${m.sku} ${m.description} ${(m.tags ?? []).join(" ")}`
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function stockValuationCents(materials: Material[]): { totalCents: number } {
  const v = valueStock(materials);
  return { totalCents: v.onHandValueCents };
}

export function usageFromJobs(
  bom: BomLine[]
): Array<{ materialId: string; quantity: number }> {
  const demand = bomDemandByMaterial(bom);
  return Object.entries(demand).map(([materialId, quantity]) => ({ materialId, quantity }));
}
