"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { NotFoundPanel } from "@/components/craftline/not-found-panel";
import { InvoiceSummary } from "@/components/craftline/invoice-summary";
import { InvoiceStatusBadge } from "@/components/craftline/status-badge";
import { MoneyText } from "@/components/craftline/money-text";
import { DateText } from "@/components/craftline/date-text";
import { ConfirmDialog } from "@/components/craftline/confirm-dialog";
import { SectionBlock } from "@/components/craftline/section-block";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAppStore } from "@/store/app-store";
import { INVOICE_STATUS_ORDER, INVOICE_STATUS_LABELS } from "@/domain/labels";
import { amountDueCents } from "@/services/invoicing";
import { nowISO, todayISO } from "@/lib/dates";
import { parseDollarsToCents } from "@/lib/money";
import type { InvoiceStatus } from "@/domain/types";

export default function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { state, saveInvoice, deleteInvoice, recordPayment, logActivity } = useAppStore();
  const router = useRouter();
  const invoice = state.invoices.find((i) => i.id === id);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<"card" | "bank" | "cash" | "check" | "other">("bank");
  const client = state.clients.find((c) => c.id === invoice?.clientId);
  const payments = useMemo(
    () => state.payments.filter((p) => p.invoiceId === id).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)),
    [state.payments, id]
  );
  const currency = state.settings.currency;

  if (!invoice) return <NotFoundPanel entity="Invoice" backHref="/invoices" backLabel="Back to invoices" />;

  const current = invoice;
  const due = amountDueCents(current, state.payments);

  function patch(partial: Partial<typeof current>) {
    saveInvoice({ ...current, ...partial, updatedAt: nowISO() });
  }

  function setStatus(status: InvoiceStatus) {
    patch({ status, ...(status === "paid" ? { paidAt: nowISO() } : {}) });
    logActivity({
      kind: status === "sent" ? "invoice_sent" : "status_change",
      entityType: "invoice",
      entityId: current.id,
      summary: `Invoice ${current.number} → ${status}`,
    });
    toast.success("Invoice updated");
  }

  function addPayment() {
    const cents = parseDollarsToCents(payAmount);
    if (cents === null || cents <= 0) {
      toast.error("Enter a valid payment amount");
      return;
    }
    recordPayment({
      invoiceId: current.id,
      clientId: current.clientId,
      amountCents: cents,
      method: payMethod,
      receivedAt: todayISO(),
      reference: "",
      notes: "",
    });
    const remaining = Math.max(0, due - cents);
    if (remaining === 0) patch({ status: "paid", paidAt: nowISO() });
    else if (current.status === "sent" || current.status === "overdue") patch({ status: "partial" });
    logActivity({
      kind: "payment",
      entityType: "payment",
      entityId: current.id,
      summary: `Payment on ${current.number}`,
    });
    setPayAmount("");
    toast.success("Payment recorded");
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <PageHeader
        title={`${invoice.number} · ${invoice.title}`}
        description={client ? `Billed to ${client.displayName}` : "No client"}
        breadcrumb={<Link href="/invoices">Invoices</Link>}
        actions={
          <>
            <InvoiceStatusBadge status={invoice.status} />
            <Select value={invoice.status} onValueChange={(v) => setStatus(v as InvoiceStatus)}>
              <SelectTrigger className="w-[150px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                {INVOICE_STATUS_ORDER.map((s) => (
                  <SelectItem key={s} value={s}>{INVOICE_STATUS_LABELS[s].label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="destructive" onClick={() => setConfirmDelete(true)}>Delete</Button>
          </>
        }
      />

      <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-6">
          <form className="space-y-4 rounded-lg border bg-card/70 p-5" onSubmit={(e) => { e.preventDefault(); toast.success("Saved"); }}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2"><Label>Title</Label><Input value={invoice.title} onChange={(e) => patch({ title: e.target.value })} /></div>
              <div className="space-y-1.5"><Label>Issued</Label><Input type="date" value={invoice.issuedAt} onChange={(e) => patch({ issuedAt: e.target.value })} /></div>
              <div className="space-y-1.5"><Label>Due</Label><Input type="date" value={invoice.dueAt} onChange={(e) => patch({ dueAt: e.target.value })} /></div>
              <div className="space-y-1.5 sm:col-span-2"><Label>Notes</Label><Input value={invoice.notes} onChange={(e) => patch({ notes: e.target.value })} /></div>
            </div>
            <Button type="submit">Save invoice</Button>
          </form>

          <SectionBlock title="Record payment" description={`Balance due: ${due / 100}`}>
            <div className="flex flex-wrap gap-2">
              <Input className="w-36" placeholder="Amount" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
              <Select value={payMethod} onValueChange={(v) => setPayMethod(v as typeof payMethod)}>
                <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="bank">Bank</SelectItem>
                  <SelectItem value="card">Card</SelectItem>
                  <SelectItem value="check">Check</SelectItem>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
              <Button type="button" onClick={addPayment}>Add payment</Button>
            </div>
          </SectionBlock>

          <SectionBlock title="Payments">
            <ul className="divide-y rounded-lg border bg-card/60">
              {payments.length === 0 ? (
                <li className="px-3 py-3 text-sm text-muted-foreground">No payments yet.</li>
              ) : (
                payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between px-3 py-2 text-sm">
                    <div>
                      <MoneyText amountCents={p.amountCents} currency={currency} />
                      <span className="ml-2 text-muted-foreground">{p.method}</span>
                    </div>
                    <DateText value={p.receivedAt} />
                  </li>
                ))
              )}
            </ul>
          </SectionBlock>
        </div>
        <InvoiceSummary invoice={invoice} payments={state.payments} currency={currency} />
      </div>

      <ConfirmDialog open={confirmDelete} onOpenChange={setConfirmDelete} title="Delete invoice?" description="Payments remain in history but this invoice document will be removed." confirmLabel="Delete" tone="destructive" onConfirm={() => { deleteInvoice(invoice.id); toast.success("Deleted"); router.push("/invoices"); }} />
    </div>
  );
}
