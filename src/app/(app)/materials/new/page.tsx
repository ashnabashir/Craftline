"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAppStore } from "@/store/app-store";
import { MATERIAL_CATEGORY_LABELS, MATERIAL_UNIT_LABELS } from "@/domain/labels";
import { newId } from "@/lib/ids";
import { nowISO } from "@/lib/dates";
import { parseDollarsToCents } from "@/lib/money";
import { requireNonEmpty } from "@/lib/validators";
import type { Material, MaterialCategory, MaterialUnit } from "@/domain/types";

export default function NewMaterialPage() {
  const { saveMaterial, logActivity, state } = useAppStore();
  const router = useRouter();
  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<MaterialCategory>("hardwood");
  const [unit, setUnit] = useState<MaterialUnit>("board_ft");
  const [unitCost, setUnitCost] = useState("8.50");
  const [sellPrice, setSellPrice] = useState("12.00");
  const [onHand, setOnHand] = useState("0");
  const [reorderPoint, setReorderPoint] = useState("10");
  const [reorderQty, setReorderQty] = useState("40");
  const [location, setLocation] = useState("Lumber rack A");
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const err = requireNonEmpty(sku, "SKU") || requireNonEmpty(name, "Name");
    if (err) { setError(err); return; }
    const stamp = nowISO();
    const material: Material = {
      id: newId(),
      sku: sku.trim(),
      name: name.trim(),
      description: description.trim(),
      category,
      unit,
      unitCostCents: parseDollarsToCents(unitCost) ?? 0,
      sellPriceCents: parseDollarsToCents(sellPrice) ?? 0,
      reorderPoint: Number(reorderPoint) || 0,
      reorderQty: Number(reorderQty) || 0,
      onHand: Number(onHand) || 0,
      reserved: 0,
      location,
      isActive: true,
      tags: [],
      createdAt: stamp,
      updatedAt: stamp,
    };
    saveMaterial(material);
    logActivity({ kind: "created", entityType: "material", entityId: material.id, summary: `Added material ${material.name}` });
    toast.success("Material added");
    router.push(`/materials/${material.id}`);
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="New material" description={`Add a SKU to ${state.settings.name}'s inventory.`} breadcrumb={<Link href="/materials">Materials</Link>} />
      <form onSubmit={submit} className="space-y-4 rounded-lg border bg-card/70 p-5">
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5"><Label>SKU</Label><Input value={sku} onChange={(e) => setSku(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="space-y-1.5">
            <Label>Category</Label>
            <Select value={category} onValueChange={(v) => setCategory(v as MaterialCategory)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(MATERIAL_CATEGORY_LABELS).map(([k, label]) => (
                  <SelectItem key={k} value={k}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Unit</Label>
            <Select value={unit} onValueChange={(v) => setUnit(v as MaterialUnit)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(MATERIAL_UNIT_LABELS).map(([k, label]) => (
                  <SelectItem key={k} value={k}>{label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5"><Label>Unit cost ($)</Label><Input value={unitCost} onChange={(e) => setUnitCost(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Sell price ($)</Label><Input value={sellPrice} onChange={(e) => setSellPrice(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>On hand</Label><Input type="number" value={onHand} onChange={(e) => setOnHand(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Location</Label><Input value={location} onChange={(e) => setLocation(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Reorder point</Label><Input type="number" value={reorderPoint} onChange={(e) => setReorderPoint(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Reorder qty</Label><Input type="number" value={reorderQty} onChange={(e) => setReorderQty(e.target.value)} /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label>Description</Label><Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} /></div>
        </div>
        <div className="flex gap-2">
          <Button type="submit">Save material</Button>
          <Button type="button" variant="outline" asChild><Link href="/materials">Cancel</Link></Button>
        </div>
      </form>
    </div>
  );
}
