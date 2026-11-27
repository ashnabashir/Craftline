"use client";

import { Plus, Trash2 } from "lucide-react";
import type { BomLine, Material } from "@/domain/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MaterialPicker } from "@/components/craftline/material-picker";
import { MoneyText } from "@/components/craftline/money-text";
import { bomLineCostCents, bomLineEffectiveQty } from "@/services/costing";
import { newId } from "@/lib/ids";
import { EmptyState } from "@/components/layout/empty-state";

export function BomEditor({
  lines,
  materials,
  currency = "USD",
  onChange,
}: {
  lines: BomLine[];
  materials: Material[];
  currency?: "USD" | "EUR" | "GBP" | "CAD" | "AUD";
  onChange: (lines: BomLine[]) => void;
}) {
  const materialMap = new Map(materials.map((m) => [m.id, m]));

  function updateLine(id: string, patch: Partial<BomLine>) {
    onChange(lines.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  }

  function addLine() {
    const material = materials[0];
    if (!material) return;
    const line: BomLine = {
      id: newId(),
      materialId: material.id,
      quantity: 1,
      wasteFactorBps: 500,
      notes: "",
      unitCostSnapshotCents: material.unitCostCents,
    };
    onChange([...lines, line]);
  }

  if (materials.length === 0) {
    return (
      <EmptyState
        title="No materials in stock catalog"
        description="Add materials before building a bill of materials."
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-base font-semibold">Bill of materials</h3>
        <Button type="button" size="sm" variant="outline" onClick={addLine}>
          <Plus className="size-4" />
          Add line
        </Button>
      </div>

      {lines.length === 0 ? (
        <p className="rounded-md border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
          No BOM lines yet. Add lumber, hardware, or finish items for this job.
        </p>
      ) : (
        <ul className="space-y-2">
          {lines.map((line) => {
            const material = materialMap.get(line.materialId);
            return (
              <li
                key={line.id}
                className="grid gap-2 rounded-md border border-border/70 bg-card/70 p-3 sm:grid-cols-[1.4fr_5rem_5rem_auto_auto]"
              >
                <MaterialPicker
                  materials={materials}
                  value={line.materialId}
                  onChange={(materialId) => {
                    const m = materialMap.get(materialId);
                    updateLine(line.id, {
                      materialId,
                      unitCostSnapshotCents: m?.unitCostCents ?? line.unitCostSnapshotCents,
                    });
                  }}
                />
                <Input
                  type="number"
                  min={0}
                  step={0.01}
                  value={line.quantity}
                  onChange={(e) =>
                    updateLine(line.id, { quantity: Number(e.target.value) || 0 })
                  }
                  aria-label="Quantity"
                />
                <Input
                  type="number"
                  min={0}
                  step={100}
                  value={line.wasteFactorBps}
                  onChange={(e) =>
                    updateLine(line.id, { wasteFactorBps: Number(e.target.value) || 0 })
                  }
                  aria-label="Waste bps"
                  title="Waste factor in basis points"
                />
                <div className="flex flex-col justify-center text-sm">
                  <span className="text-xs text-muted-foreground">
                    Eff. {bomLineEffectiveQty(line).toFixed(2)} · {material?.unit ?? "ea"}
                  </span>
                  <MoneyText
                    amountCents={bomLineCostCents(line, material)}
                    currency={currency}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => onChange(lines.filter((l) => l.id !== line.id))}
                  aria-label="Remove line"
                >
                  <Trash2 className="size-4" />
                </Button>
                <Input
                  className="sm:col-span-5"
                  placeholder="Line notes"
                  value={line.notes}
                  onChange={(e) => updateLine(line.id, { notes: e.target.value })}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
