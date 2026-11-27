"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { NotFoundPanel } from "@/components/craftline/not-found-panel";
import { MoneyText } from "@/components/craftline/money-text";
import { StatusBadge } from "@/components/craftline/status-badge";
import { ConfirmDialog } from "@/components/craftline/confirm-dialog";
import { SectionBlock } from "@/components/craftline/section-block";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useAppStore } from "@/store/app-store";
import { MATERIAL_CATEGORY_LABELS, MATERIAL_UNIT_LABELS } from "@/domain/labels";
import { isLowStock, stockPosition } from "@/services/inventory";
import { nowISO } from "@/lib/dates";
import { parseDollarsToCents } from "@/lib/money";

export default function MaterialDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { state, saveMaterial, deleteMaterial, logActivity } = useAppStore();
  const router = useRouter();
  const material = state.materials.find((m) => m.id === id);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const currency = state.settings.currency;
  const supplier = state.suppliers.find((s) => s.id === material?.supplierId);
  const usedOn = state.jobs.filter((j) => j.bom.some((b) => b.materialId === id));

  if (!material) {
    return <NotFoundPanel entity="Material" backHref="/materials" backLabel="Back to materials" />;
  }

  const pos = stockPosition(material);

  function patch(partial: Partial<typeof material>) {
    saveMaterial({ ...material!, ...partial, updatedAt: nowISO() });
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <PageHeader
        title={material.name}
        description={`${material.sku} · ${MATERIAL_CATEGORY_LABELS[material.category]} · ${MATERIAL_UNIT_LABELS[material.unit]}`}
        breadcrumb={<Link href="/materials">Materials</Link>}
        actions={
          <>
            {isLowStock(material) ? <StatusBadge label="Low stock" tone="warning" /> : null}
            <Button variant="destructive" onClick={() => setConfirmDelete(true)}>Delete</Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-lg border bg-card/70 p-3">
          <div className="text-xs text-muted-foreground">On hand</div>
          <div className="font-display text-xl font-semibold tabular-nums">{material.onHand}</div>
        </div>
        <div className="rounded-lg border bg-card/70 p-3">
          <div className="text-xs text-muted-foreground">Available</div>
          <div className="font-display text-xl font-semibold tabular-nums">{pos.available}</div>
        </div>
        <div className="rounded-lg border bg-card/70 p-3">
          <div className="text-xs text-muted-foreground">Unit cost</div>
          <div className="font-display text-xl font-semibold"><MoneyText amountCents={material.unitCostCents} currency={currency} /></div>
        </div>
        <div className="rounded-lg border bg-card/70 p-3">
          <div className="text-xs text-muted-foreground">Sell price</div>
          <div className="font-display text-xl font-semibold"><MoneyText amountCents={material.sellPriceCents} currency={currency} /></div>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <form
          className="space-y-4 rounded-lg border bg-card/70 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            toast.success("Material saved");
            logActivity({ kind: "updated", entityType: "material", entityId: material.id, summary: `Updated ${material.name}` });
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5"><Label>Name</Label><Input value={material.name} onChange={(e) => patch({ name: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>SKU</Label><Input value={material.sku} onChange={(e) => patch({ sku: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>On hand</Label><Input type="number" value={material.onHand} onChange={(e) => patch({ onHand: Number(e.target.value) || 0 })} /></div>
            <div className="space-y-1.5"><Label>Reserved</Label><Input type="number" value={material.reserved} onChange={(e) => patch({ reserved: Number(e.target.value) || 0 })} /></div>
            <div className="space-y-1.5"><Label>Reorder point</Label><Input type="number" value={material.reorderPoint} onChange={(e) => patch({ reorderPoint: Number(e.target.value) || 0 })} /></div>
            <div className="space-y-1.5"><Label>Reorder qty</Label><Input type="number" value={material.reorderQty} onChange={(e) => patch({ reorderQty: Number(e.target.value) || 0 })} /></div>
            <div className="space-y-1.5">
              <Label>Unit cost ($)</Label>
              <Input defaultValue={(material.unitCostCents / 100).toFixed(2)} key={`c-${material.unitCostCents}`} onBlur={(e) => { const c = parseDollarsToCents(e.target.value); if (c !== null) patch({ unitCostCents: c }); }} />
            </div>
            <div className="space-y-1.5">
              <Label>Sell price ($)</Label>
              <Input defaultValue={(material.sellPriceCents / 100).toFixed(2)} key={`s-${material.sellPriceCents}`} onBlur={(e) => { const c = parseDollarsToCents(e.target.value); if (c !== null) patch({ sellPriceCents: c }); }} />
            </div>
            <div className="space-y-1.5"><Label>Location</Label><Input value={material.location} onChange={(e) => patch({ location: e.target.value })} /></div>
            <div className="flex items-center gap-3 pt-6">
              <Switch checked={material.isActive} onCheckedChange={(v) => patch({ isActive: v })} id="active" />
              <Label htmlFor="active">Active</Label>
            </div>
            <div className="space-y-1.5 sm:col-span-2"><Label>Description</Label><Textarea value={material.description} onChange={(e) => patch({ description: e.target.value })} rows={4} /></div>
          </div>
          <Button type="submit">Save changes</Button>
        </form>

        <div className="space-y-6">
          <SectionBlock title="Supplier">
            {supplier ? (
              <Link href={`/suppliers/${supplier.id}`} className="text-sm font-medium text-primary hover:underline">
                {supplier.name}
              </Link>
            ) : (
              <p className="text-sm text-muted-foreground">No supplier linked.</p>
            )}
          </SectionBlock>
          <SectionBlock title="Used on jobs" description={`${usedOn.length} jobs reference this SKU`}>
            <ul className="divide-y rounded-lg border bg-card/60">
              {usedOn.length === 0 ? (
                <li className="px-3 py-3 text-sm text-muted-foreground">Not on any BOM yet.</li>
              ) : (
                usedOn.slice(0, 10).map((j) => (
                  <li key={j.id}>
                    <Link href={`/jobs/${j.id}`} className="list-row block px-3 py-2 text-sm">{j.number} · {j.title}</Link>
                  </li>
                ))
              )}
            </ul>
          </SectionBlock>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete material?"
        description="Jobs that reference this SKU will keep the BOM id but lose catalog details."
        confirmLabel="Delete"
        tone="destructive"
        onConfirm={() => {
          deleteMaterial(material.id);
          toast.success("Material deleted");
          router.push("/materials");
        }}
      />
    </div>
  );
}
