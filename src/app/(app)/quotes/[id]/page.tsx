"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { NotFoundPanel } from "@/components/craftline/not-found-panel";
import { QuoteLinesEditor } from "@/components/craftline/quote-lines-editor";
import { QuoteStatusBadge } from "@/components/craftline/status-badge";
import { MoneyText } from "@/components/craftline/money-text";
import { ConfirmDialog } from "@/components/craftline/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAppStore } from "@/store/app-store";
import { QUOTE_STATUS_ORDER, QUOTE_STATUS_LABELS } from "@/domain/labels";
import { quoteTotals } from "@/services/costing";
import { nowISO } from "@/lib/dates";
import type { QuoteStatus } from "@/domain/types";

export default function QuoteDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { state, saveQuote, deleteQuote, logActivity } = useAppStore();
  const router = useRouter();
  const quote = state.quotes.find((q) => q.id === id);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const client = state.clients.find((c) => c.id === quote?.clientId);
  const currency = state.settings.currency;

  if (!quote) return <NotFoundPanel entity="Quote" backHref="/quotes" backLabel="Back to quotes" />;

  const totals = quoteTotals(quote);

  const current = quote;
  function patch(partial: Partial<typeof current>) {
    saveQuote({ ...current, ...partial, updatedAt: nowISO() });
  }

  function setStatus(status: QuoteStatus) {
    const extra = status === "sent" ? { sentAt: nowISO() } : status === "accepted" ? { acceptedAt: nowISO() } : {};
    patch({ status, ...extra });
    logActivity({
      kind: status === "sent" ? "quote_sent" : "status_change",
      entityType: "quote",
      entityId: current.id,
      summary: `Quote ${current.number} → ${status}`,
    });
    toast.success("Quote status updated");
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <PageHeader
        title={`${quote.number} · ${quote.title}`}
        description={client ? `Prepared for ${client.displayName}` : "No client"}
        breadcrumb={<Link href="/quotes">Quotes</Link>}
        actions={
          <>
            <QuoteStatusBadge status={quote.status} />
            <Select value={quote.status} onValueChange={(v) => setStatus(v as QuoteStatus)}>
              <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                {QUOTE_STATUS_ORDER.map((s) => (
                  <SelectItem key={s} value={s}>{QUOTE_STATUS_LABELS[s].label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="destructive" onClick={() => setConfirmDelete(true)}>Delete</Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-lg border bg-card/70 p-3"><div className="text-xs text-muted-foreground">Subtotal</div><div className="font-display text-lg font-semibold"><MoneyText amountCents={totals.subtotalCents} currency={currency} /></div></div>
        <div className="rounded-lg border bg-card/70 p-3"><div className="text-xs text-muted-foreground">Discount</div><div className="font-display text-lg font-semibold"><MoneyText amountCents={totals.discountCents} currency={currency} /></div></div>
        <div className="rounded-lg border bg-card/70 p-3"><div className="text-xs text-muted-foreground">Tax</div><div className="font-display text-lg font-semibold"><MoneyText amountCents={totals.taxCents} currency={currency} /></div></div>
        <div className="rounded-lg border bg-card/70 p-3"><div className="text-xs text-muted-foreground">Total</div><div className="font-display text-lg font-semibold"><MoneyText amountCents={totals.totalCents} currency={currency} /></div></div>
      </div>

      <form className="space-y-4 rounded-lg border bg-card/70 p-5" onSubmit={(e) => { e.preventDefault(); toast.success("Quote saved"); }}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2"><Label>Title</Label><Input value={quote.title} onChange={(e) => patch({ title: e.target.value })} /></div>
          <div className="space-y-1.5"><Label>Valid until</Label><Input type="date" value={quote.validUntil} onChange={(e) => patch({ validUntil: e.target.value })} /></div>
          <div className="space-y-1.5"><Label>Discount (bps)</Label><Input type="number" value={quote.discountBps} onChange={(e) => patch({ discountBps: Number(e.target.value) || 0 })} /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label>Intro</Label><Textarea value={quote.intro} onChange={(e) => patch({ intro: e.target.value })} rows={3} /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label>Notes</Label><Textarea value={quote.notes} onChange={(e) => patch({ notes: e.target.value })} rows={2} /></div>
        </div>
        <QuoteLinesEditor lines={quote.lines} onChange={(lines) => patch({ lines })} currency={currency} />
        <Button type="submit">Save quote</Button>
      </form>

      <ConfirmDialog open={confirmDelete} onOpenChange={setConfirmDelete} title="Delete quote?" description="This draft or sent quote will be removed from the workspace." confirmLabel="Delete" tone="destructive" onConfirm={() => { deleteQuote(quote.id); toast.success("Deleted"); router.push("/quotes"); }} />
    </div>
  );
}
