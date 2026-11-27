"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { ClientPicker } from "@/components/craftline/client-picker";
import { QuoteLinesEditor } from "@/components/craftline/quote-lines-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useAppStore } from "@/store/app-store";
import { newId, nextSequential } from "@/lib/ids";
import { addDaysISO, nowISO, todayISO } from "@/lib/dates";
import { requireNonEmpty } from "@/lib/validators";
import type { Quote, QuoteLine } from "@/domain/types";

export default function NewQuotePage() {
  const { state, saveQuote, logActivity } = useAppStore();
  const router = useRouter();
  const [clientId, setClientId] = useState(state.clients[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [intro, setIntro] = useState("Thank you for the opportunity to quote this work.");
  const [validUntil, setValidUntil] = useState(addDaysISO(todayISO(), state.settings.quoteValidityDays));
  const [discountBps, setDiscountBps] = useState("0");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<QuoteLine[]>([
    { id: newId(), kind: "labor", description: "Shop labor", quantity: 8, unitPriceCents: state.settings.defaultLaborRateCents },
  ]);
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const err = requireNonEmpty(clientId, "Client") || requireNonEmpty(title, "Title");
    if (err) { setError(err); return; }
    if (lines.length === 0) { setError("Add at least one line"); return; }
    const stamp = nowISO();
    const quote: Quote = {
      id: newId(),
      number: nextSequential(state.quotes.map((q) => q.number), "Q"),
      clientId,
      status: "draft",
      title: title.trim(),
      intro,
      lines,
      discountBps: Number(discountBps) || 0,
      taxRateBps: state.settings.taxRateBps,
      validUntil,
      notes,
      createdAt: stamp,
      updatedAt: stamp,
    };
    saveQuote(quote);
    logActivity({ kind: "created", entityType: "quote", entityId: quote.id, summary: `Created quote ${quote.number}` });
    toast.success(`Quote ${quote.number} created`);
    router.push(`/quotes/${quote.id}`);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="New quote" description="Build a priced offer for a client." breadcrumb={<Link href="/quotes">Quotes</Link>} />
      <form onSubmit={submit} className="space-y-5 rounded-lg border bg-card/70 p-5">
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5"><Label>Client</Label><ClientPicker clients={state.clients} value={clientId} onChange={setClientId} /></div>
          <div className="space-y-1.5"><Label>Valid until</Label><Input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label>Title</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label>Intro</Label><Textarea value={intro} onChange={(e) => setIntro(e.target.value)} rows={3} /></div>
          <div className="space-y-1.5"><Label>Discount (bps)</Label><Input type="number" value={discountBps} onChange={(e) => setDiscountBps(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Notes</Label><Input value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
        </div>
        <QuoteLinesEditor lines={lines} onChange={setLines} currency={state.settings.currency} />
        <div className="flex gap-2">
          <Button type="submit">Create quote</Button>
          <Button type="button" variant="outline" asChild><Link href="/quotes">Cancel</Link></Button>
        </div>
      </form>
    </div>
  );
}
