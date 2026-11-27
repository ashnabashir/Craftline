"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { ClientPicker } from "@/components/craftline/client-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAppStore } from "@/store/app-store";
import { newId, nextSequential } from "@/lib/ids";
import { addDaysISO, nowISO, todayISO } from "@/lib/dates";
import { parseDollarsToCents } from "@/lib/money";
import { requireNonEmpty } from "@/lib/validators";
import type { Invoice, InvoiceLine } from "@/domain/types";

export default function NewInvoicePage() {
  const { state, saveInvoice, logActivity } = useAppStore();
  const router = useRouter();
  const [clientId, setClientId] = useState(state.clients[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [issuedAt, setIssuedAt] = useState(todayISO());
  const [dueAt, setDueAt] = useState(addDaysISO(todayISO(), state.settings.invoiceDueDays));
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<InvoiceLine[]>([
    { id: newId(), description: "Deposit / progress billing", quantity: 1, unitPriceCents: 50000, kind: "deposit" },
  ]);
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const err = requireNonEmpty(clientId, "Client") || requireNonEmpty(title, "Title");
    if (err) { setError(err); return; }
    const stamp = nowISO();
    const invoice: Invoice = {
      id: newId(),
      number: nextSequential(state.invoices.map((i) => i.number), "INV"),
      clientId,
      status: "draft",
      title: title.trim(),
      lines,
      taxRateBps: state.settings.taxRateBps,
      issuedAt,
      dueAt,
      notes,
      createdAt: stamp,
      updatedAt: stamp,
    };
    saveInvoice(invoice);
    logActivity({ kind: "created", entityType: "invoice", entityId: invoice.id, summary: `Created invoice ${invoice.number}` });
    toast.success(`Invoice ${invoice.number} created`);
    router.push(`/invoices/${invoice.id}`);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="New invoice" description="Bill a client for shop work." breadcrumb={<Link href="/invoices">Invoices</Link>} />
      <form onSubmit={submit} className="space-y-5 rounded-lg border bg-card/70 p-5">
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5"><Label>Client</Label><ClientPicker clients={state.clients} value={clientId} onChange={setClientId} /></div>
          <div className="space-y-1.5"><Label>Title</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Issued</Label><Input type="date" value={issuedAt} onChange={(e) => setIssuedAt(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Due</Label><Input type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label>Notes</Label><Input value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
        </div>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-semibold">Lines</h3>
            <Button type="button" size="sm" variant="outline" onClick={() => setLines([...lines, { id: newId(), description: "", quantity: 1, unitPriceCents: 0, kind: "other" }])}>
              <Plus className="size-4" /> Add line
            </Button>
          </div>
          {lines.map((line) => (
            <div key={line.id} className="grid gap-2 rounded-md border p-3 md:grid-cols-[7rem_1fr_5rem_7rem_auto]">
              <Select value={line.kind} onValueChange={(v) => setLines(lines.map((l) => l.id === line.id ? { ...l, kind: v as InvoiceLine["kind"] } : l))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="labor">Labor</SelectItem>
                  <SelectItem value="material">Material</SelectItem>
                  <SelectItem value="deposit">Deposit</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
              <Input placeholder="Description" value={line.description} onChange={(e) => setLines(lines.map((l) => l.id === line.id ? { ...l, description: e.target.value } : l))} />
              <Input type="number" value={line.quantity} onChange={(e) => setLines(lines.map((l) => l.id === line.id ? { ...l, quantity: Number(e.target.value) || 0 } : l))} />
              <Input defaultValue={(line.unitPriceCents / 100).toFixed(2)} key={`${line.id}-${line.unitPriceCents}`} onBlur={(e) => { const c = parseDollarsToCents(e.target.value); if (c !== null) setLines(lines.map((l) => l.id === line.id ? { ...l, unitPriceCents: c } : l)); }} />
              <Button type="button" variant="ghost" size="icon" onClick={() => setLines(lines.filter((l) => l.id !== line.id))}><Trash2 className="size-4" /></Button>
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <Button type="submit">Create invoice</Button>
          <Button type="button" variant="outline" asChild><Link href="/invoices">Cancel</Link></Button>
        </div>
      </form>
    </div>
  );
}
