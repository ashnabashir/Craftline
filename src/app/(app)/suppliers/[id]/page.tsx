"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { NotFoundPanel } from "@/components/craftline/not-found-panel";
import { SectionBlock } from "@/components/craftline/section-block";
import { PoStatusBadge } from "@/components/craftline/status-badge";
import { MoneyText } from "@/components/craftline/money-text";
import { ConfirmDialog } from "@/components/craftline/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useAppStore } from "@/store/app-store";
import { MATERIAL_CATEGORY_LABELS } from "@/domain/labels";
import { nowISO } from "@/lib/dates";
import { sumCents } from "@/lib/money";

export default function SupplierDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { state, saveSupplier, deleteSupplier } = useAppStore();
  const router = useRouter();
  const supplier = state.suppliers.find((s) => s.id === id);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const currency = state.settings.currency;

  const materials = useMemo(
    () => state.materials.filter((m) => m.supplierId === id),
    [state.materials, id]
  );
  const pos = useMemo(
    () => state.purchaseOrders.filter((p) => p.supplierId === id),
    [state.purchaseOrders, id]
  );

  if (!supplier) {
    return <NotFoundPanel entity="Supplier" backHref="/suppliers" backLabel="Back to suppliers" />;
  }

  function patch(partial: Partial<typeof supplier>) {
    saveSupplier({ ...supplier!, ...partial, updatedAt: nowISO() });
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <PageHeader
        title={supplier.name}
        description={`${supplier.contactName} · lead time ${supplier.leadTimeDays} days · terms net ${supplier.paymentTermsDays}`}
        breadcrumb={<Link href="/suppliers">Suppliers</Link>}
        actions={<Button variant="destructive" onClick={() => setConfirmDelete(true)}>Delete</Button>}
      />

      <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr]">
        <form
          className="space-y-4 rounded-lg border bg-card/70 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            toast.success("Supplier saved");
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2"><Label>Name</Label><Input value={supplier.name} onChange={(e) => patch({ name: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Contact</Label><Input value={supplier.contactName} onChange={(e) => patch({ contactName: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Website</Label><Input value={supplier.website} onChange={(e) => patch({ website: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Email</Label><Input value={supplier.email} onChange={(e) => patch({ email: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Phone</Label><Input value={supplier.phone} onChange={(e) => patch({ phone: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Lead time (days)</Label><Input type="number" value={supplier.leadTimeDays} onChange={(e) => patch({ leadTimeDays: Number(e.target.value) || 0 })} /></div>
            <div className="space-y-1.5"><Label>Payment terms (days)</Label><Input type="number" value={supplier.paymentTermsDays} onChange={(e) => patch({ paymentTermsDays: Number(e.target.value) || 0 })} /></div>
            <div className="flex items-center gap-3 pt-6">
              <Switch checked={supplier.isActive} onCheckedChange={(v) => patch({ isActive: v })} id="active" />
              <Label htmlFor="active">Active</Label>
            </div>
            <div className="space-y-1.5 sm:col-span-2"><Label>Notes</Label><Textarea value={supplier.notes} onChange={(e) => patch({ notes: e.target.value })} rows={4} /></div>
          </div>
          <div className="text-xs text-muted-foreground">
            Categories: {supplier.categories.map((c) => MATERIAL_CATEGORY_LABELS[c]).join(", ") || "—"}
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">Address</legend>
            <Input value={supplier.address.line1} onChange={(e) => patch({ address: { ...supplier.address, line1: e.target.value } })} />
            <div className="grid gap-2 sm:grid-cols-3">
              <Input value={supplier.address.city} onChange={(e) => patch({ address: { ...supplier.address, city: e.target.value } })} placeholder="City" />
              <Input value={supplier.address.region} onChange={(e) => patch({ address: { ...supplier.address, region: e.target.value } })} placeholder="Region" />
              <Input value={supplier.address.postalCode} onChange={(e) => patch({ address: { ...supplier.address, postalCode: e.target.value } })} placeholder="Postal" />
            </div>
          </fieldset>
          <Button type="submit">Save changes</Button>
        </form>

        <div className="space-y-6">
          <SectionBlock title="Materials" description={`${materials.length} catalog SKUs`}>
            <ul className="divide-y rounded-lg border bg-card/60 max-h-72 overflow-auto">
              {materials.length === 0 ? (
                <li className="px-3 py-3 text-sm text-muted-foreground">No linked materials.</li>
              ) : (
                materials.slice(0, 20).map((m) => (
                  <li key={m.id}>
                    <Link href={`/materials/${m.id}`} className="list-row flex items-center justify-between px-3 py-2 text-sm">
                      <span>{m.name}</span>
                      <MoneyText amountCents={m.unitCostCents} currency={currency} muted />
                    </Link>
                  </li>
                ))
              )}
            </ul>
          </SectionBlock>
          <SectionBlock title="Purchase orders">
            <ul className="divide-y rounded-lg border bg-card/60">
              {pos.length === 0 ? (
                <li className="px-3 py-3 text-sm text-muted-foreground">No POs.</li>
              ) : (
                pos.map((po) => {
                  const total = sumCents(po.lines.map((l) => Math.round(l.quantity * l.unitCostCents)));
                  return (
                    <li key={po.id}>
                      <Link href={`/purchase-orders/${po.id}`} className="list-row flex items-center justify-between px-3 py-2">
                        <div>
                          <div className="text-sm font-medium">{po.number}</div>
                          <MoneyText amountCents={total} currency={currency} className="text-xs" muted />
                        </div>
                        <PoStatusBadge status={po.status} />
                      </Link>
                    </li>
                  );
                })
              )}
            </ul>
          </SectionBlock>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete supplier?"
        description="Linked materials keep their supplier id but this vendor record will be removed."
        confirmLabel="Delete"
        tone="destructive"
        onConfirm={() => {
          deleteSupplier(supplier.id);
          toast.success("Supplier deleted");
          router.push("/suppliers");
        }}
      />
    </div>
  );
}
