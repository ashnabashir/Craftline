"use client";

import { Plus, Trash2 } from "lucide-react";
import type { InvoiceLine } from "@/domain/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MoneyText } from "@/components/craftline/money-text";
import { invoiceLineTotalCents } from "@/services/costing";
import { newId } from "@/lib/ids";
import { parseDollarsToCents, formatCents } from "@/lib/money";

export function InvoiceLinesEditor({
  lines,
  currency = "USD",
  onChange,
}: {
  lines: InvoiceLine[];
  currency?: "USD" | "EUR" | "GBP" | "CAD" | "AUD";
  onChange: (lines: InvoiceLine[]) => void;
}) {
  function update(id: string, patch: Partial<InvoiceLine>) {
    onChange(lines.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  }

  function addLine() {
    onChange([
      ...lines,
      {
        id: newId(),
        kind: "labor",
        description: "",
        quantity: 1,
        unitPriceCents: 0,
      },
    ]);
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-base font-semibold">Invoice lines</h3>
        <Button type="button" size="sm" variant="outline" onClick={addLine}>
          <Plus className="size-4" />
          Add line
        </Button>
      </div>

      {lines.length === 0 ? (
        <p className="rounded-md border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
          Add labor, material, deposit, or other billing lines.
        </p>
      ) : (
        <ul className="space-y-2">
          {lines.map((line) => (
            <li
              key={line.id}
              className="grid gap-2 rounded-md border border-border/70 bg-card/70 p-3 md:grid-cols-[7rem_1fr_5rem_7rem_auto_auto]"
            >
              <Select
                value={line.kind}
                onValueChange={(v) => update(line.id, { kind: v as InvoiceLine["kind"] })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="labor">Labor</SelectItem>
                  <SelectItem value="material">Material</SelectItem>
                  <SelectItem value="deposit">Deposit</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
              <Input
                placeholder="Description"
                value={line.description}
                onChange={(e) => update(line.id, { description: e.target.value })}
              />
              <Input
                type="number"
                min={0}
                step={0.01}
                value={line.quantity}
                onChange={(e) => update(line.id, { quantity: Number(e.target.value) || 0 })}
                aria-label="Quantity"
              />
              <Input
                defaultValue={(line.unitPriceCents / 100).toFixed(2)}
                key={`${line.id}-${line.unitPriceCents}`}
                onBlur={(e) => {
                  const cents = parseDollarsToCents(e.target.value);
                  if (cents !== null) update(line.id, { unitPriceCents: cents });
                }}
                aria-label="Unit price"
              />
              <div className="flex items-center text-sm">
                <MoneyText amountCents={invoiceLineTotalCents(line)} currency={currency} />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => onChange(lines.filter((l) => l.id !== line.id))}
                aria-label="Remove"
              >
                <Trash2 className="size-4" />
              </Button>
              <div className="text-xs text-muted-foreground md:col-span-6">
                Unit {formatCents(line.unitPriceCents, currency)}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
