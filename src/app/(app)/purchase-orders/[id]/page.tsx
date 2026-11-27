"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { NotFoundPanel } from "@/components/craftline/not-found-panel";
import { PoStatusBadge } from "@/components/craftline/status-badge";
import { MoneyText } from "@/components/craftline/money-text";
import { ConfirmDialog } from "@/components/craftline/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAppStore } from "@/store/app-store";
import { PO_STATUS_ORDER, PO_STATUS_LABELS } from "@/domain/labels";
import { receivePurchaseOrderLines } from "@/services/inventory";
import { nowISO, todayISO } from "@/lib/dates";
import { sumCents } from "@/lib/money";
import type { PurchaseOrder } from "@/domain/types";

export default function PurchaseOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { state, savePO, deletePO, replaceMaterials } = useAppStore();
  const router = useRouter();
  const po = state.purchaseOrders.find((p) => p.id === id);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const supplier = state.suppliers.find((s) => s.id === po?.supplierId);
  const materials = useMemo(() => new Map(state.materials.map((m) => [m.id, m])), [state.materials]);
  const currency = state.settings.currency;

  if (!po) {
    return <NotFoundPanel entity="Purchase order" backHref="/purchase-orders" backLabel="Back to POs" />;
  }

  const total = sumCents(po.lines.map((l) => Math.round(l.quantity * l.unitCostCents)));

  const current = po;
  function patch(partial: Partial<PurchaseOrder>) {
    savePO({ ...current, ...partial, updatedAt: nowISO() });
  }

  function markReceived() {
    const receipts = current.lines.map((line) => ({
      materialId: line.materialId,
      quantity: line.quantity,
      unitCostCents: line.unitCostCents,
    }));
    const result = receivePurchaseOrderLines(current, state.materials, receipts);
    replaceMaterials(result.materials);
    patch({
      status: result.poStatus,
      receivedAt: result.poStatus === "received" ? todayISO() : current.receivedAt,
    });
    toast.success("PO received into inventory");
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <PageHeader
        title={po.number}
        description={supplier ? `Supplier: ${supplier.name}` : "Unknown supplier"}
        breadcrumb={<Link href="/purchase-orders">Purchase orders</Link>}
        actions={
          <>
            <PoStatusBadge status={po.status} />
            <Select
              value={po.status}
              onValueChange={(v) => {
                const status = v as PurchaseOrder["status"];
                patch({
                  status,
                  ...(status === "ordered" && !po.orderedAt ? { orderedAt: todayISO() } : {}),
                });
                toast.success("Status updated");
              }}
            >
              <SelectTrigger className="w-[150px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                {PO_STATUS_ORDER.map((s) => (
                  <SelectItem key={s} value={s}>{PO_STATUS_LABELS[s].label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {po.status !== "received" && po.status !== "cancelled" ? (
              <Button onClick={markReceived}>Receive all</Button>
            ) : null}
            <Button variant="destructive" onClick={() => setConfirmDelete(true)}>Delete</Button>
          </>
        }
      />

      <div className="rounded-lg border bg-card/70 p-4">
        <div className="text-xs uppercase text-muted-foreground">Order total</div>
        <div className="font-display text-2xl font-semibold">
          <MoneyText amountCents={total} currency={currency} />
        </div>
      </div>

      <form
        className="space-y-4 rounded-lg border bg-card/70 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          toast.success("PO saved");
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5"><Label>Ordered at</Label><Input type="date" value={po.orderedAt ?? ""} onChange={(e) => patch({ orderedAt: e.target.value || undefined })} /></div>
          <div className="space-y-1.5"><Label>Expected at</Label><Input type="date" value={po.expectedAt ?? ""} onChange={(e) => patch({ expectedAt: e.target.value || undefined })} /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label>Notes</Label><Textarea value={po.notes} onChange={(e) => patch({ notes: e.target.value })} rows={3} /></div>
        </div>
        <Button type="submit">Save</Button>
      </form>

      <div className="overflow-hidden rounded-lg border bg-card/60">
        <table className="w-full text-sm">
          <thead className="border-b bg-secondary/40 text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Material</th>
              <th className="px-3 py-2">Qty</th>
              <th className="px-3 py-2">Unit cost</th>
              <th className="px-3 py-2">Extended</th>
            </tr>
          </thead>
          <tbody>
            {po.lines.map((line) => {
              const mat = materials.get(line.materialId);
              return (
                <tr key={line.id} className="border-b border-border/60">
                  <td className="px-3 py-2">
                    {mat ? (
                      <Link href={`/materials/${mat.id}`} className="font-medium hover:underline">{mat.name}</Link>
                    ) : (
                      line.materialId
                    )}
                    <div className="text-xs text-muted-foreground">{mat?.sku}</div>
                  </td>
                  <td className="px-3 py-2 tabular-nums">{line.quantity}</td>
                  <td className="px-3 py-2"><MoneyText amountCents={line.unitCostCents} currency={currency} /></td>
                  <td className="px-3 py-2"><MoneyText amountCents={Math.round(line.quantity * line.unitCostCents)} currency={currency} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete purchase order?"
        description="This PO will be removed from the workspace."
        confirmLabel="Delete"
        tone="destructive"
        onConfirm={() => {
          deletePO(po.id);
          toast.success("Deleted");
          router.push("/purchase-orders");
        }}
      />
    </div>
  );
}
