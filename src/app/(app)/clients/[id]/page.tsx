"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { NotFoundPanel } from "@/components/craftline/not-found-panel";
import { SectionBlock } from "@/components/craftline/section-block";
import { JobStatusBadge, QuoteStatusBadge, InvoiceStatusBadge } from "@/components/craftline/status-badge";
import { ConfirmDialog } from "@/components/craftline/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useAppStore } from "@/store/app-store";
import { nowISO } from "@/lib/dates";
import { parseDollarsToCents } from "@/lib/money";
import type { Client } from "@/domain/types";

export default function ClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { state, saveClient, deleteClient, logActivity } = useAppStore();
  const router = useRouter();
  const client = state.clients.find((c) => c.id === id);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const relatedJobs = useMemo(
    () => state.jobs.filter((j) => j.clientId === id),
    [state.jobs, id]
  );
  const relatedQuotes = useMemo(
    () => state.quotes.filter((q) => q.clientId === id),
    [state.quotes, id]
  );
  const relatedInvoices = useMemo(
    () => state.invoices.filter((i) => i.clientId === id),
    [state.invoices, id]
  );

  if (!client) {
    return <NotFoundPanel entity="Client" backHref="/clients" backLabel="Back to clients" />;
  }

  const current = client;

  function patch(partial: Partial<Client>) {
    saveClient({ ...current, ...partial, updatedAt: nowISO() });
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <PageHeader
        title={client.displayName}
        description={client.company || client.email}
        breadcrumb={<Link href="/clients">Clients</Link>}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={`/jobs/new?clientId=${client.id}`}>New job</Link>
            </Button>
            <Button variant="destructive" onClick={() => setConfirmDelete(true)}>
              Delete
            </Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <form
          className="space-y-4 rounded-lg border border-border/80 bg-card/70 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            toast.success("Client updated");
            logActivity({
              kind: "updated",
              entityType: "client",
              entityId: client.id,
              summary: `Updated client ${client.displayName}`,
            });
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Display name</Label>
              <Input
                value={client.displayName}
                onChange={(e) => patch({ displayName: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Company</Label>
              <Input
                value={client.company ?? ""}
                onChange={(e) => patch({ company: e.target.value || undefined })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Email</Label>
              <Input value={client.email} onChange={(e) => patch({ email: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Phone</Label>
              <Input value={client.phone} onChange={(e) => patch({ phone: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Credit limit ($)</Label>
              <Input
                defaultValue={(client.creditLimitCents / 100).toFixed(2)}
                key={client.creditLimitCents}
                onBlur={(e) => {
                  const cents = parseDollarsToCents(e.target.value);
                  if (cents !== null) patch({ creditLimitCents: cents });
                }}
              />
            </div>
            <div className="flex items-center gap-3 pt-6">
              <Switch
                checked={client.isActive}
                onCheckedChange={(v) => patch({ isActive: v })}
                id="active"
              />
              <Label htmlFor="active">Active client</Label>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Notes</Label>
              <Textarea
                value={client.notes}
                onChange={(e) => patch({ notes: e.target.value })}
                rows={4}
              />
            </div>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">Billing address</legend>
            <Input
              value={client.billingAddress.line1}
              onChange={(e) =>
                patch({ billingAddress: { ...client.billingAddress, line1: e.target.value } })
              }
              placeholder="Street"
            />
            <div className="grid gap-2 sm:grid-cols-3">
              <Input
                value={client.billingAddress.city}
                onChange={(e) =>
                  patch({ billingAddress: { ...client.billingAddress, city: e.target.value } })
                }
                placeholder="City"
              />
              <Input
                value={client.billingAddress.region}
                onChange={(e) =>
                  patch({ billingAddress: { ...client.billingAddress, region: e.target.value } })
                }
                placeholder="Region"
              />
              <Input
                value={client.billingAddress.postalCode}
                onChange={(e) =>
                  patch({ billingAddress: {
                    ...client.billingAddress,
                    postalCode: e.target.value,
                  } })
                }
                placeholder="Postal"
              />
            </div>
          </fieldset>
          <Button type="submit">Save changes</Button>
        </form>

        <div className="space-y-6">
          <SectionBlock title="Jobs" description={`${relatedJobs.length} linked`}>
            <ul className="divide-y divide-border/70 overflow-hidden rounded-lg border bg-card/60">
              {relatedJobs.length === 0 ? (
                <li className="px-3 py-4 text-sm text-muted-foreground">No jobs yet.</li>
              ) : (
                relatedJobs.slice(0, 8).map((job) => (
                  <li key={job.id}>
                    <Link href={`/jobs/${job.id}`} className="list-row flex items-center justify-between px-3 py-2.5">
                      <span className="text-sm font-medium">{job.number} · {job.title}</span>
                      <JobStatusBadge status={job.status} />
                    </Link>
                  </li>
                ))
              )}
            </ul>
          </SectionBlock>
          <SectionBlock title="Quotes">
            <ul className="divide-y divide-border/70 overflow-hidden rounded-lg border bg-card/60">
              {relatedQuotes.length === 0 ? (
                <li className="px-3 py-4 text-sm text-muted-foreground">No quotes.</li>
              ) : (
                relatedQuotes.slice(0, 6).map((q) => (
                  <li key={q.id}>
                    <Link href={`/quotes/${q.id}`} className="list-row flex items-center justify-between px-3 py-2.5">
                      <span className="text-sm">{q.number}</span>
                      <QuoteStatusBadge status={q.status} />
                    </Link>
                  </li>
                ))
              )}
            </ul>
          </SectionBlock>
          <SectionBlock title="Invoices">
            <ul className="divide-y divide-border/70 overflow-hidden rounded-lg border bg-card/60">
              {relatedInvoices.length === 0 ? (
                <li className="px-3 py-4 text-sm text-muted-foreground">No invoices.</li>
              ) : (
                relatedInvoices.slice(0, 6).map((inv) => (
                  <li key={inv.id}>
                    <Link href={`/invoices/${inv.id}`} className="list-row flex items-center justify-between px-3 py-2.5">
                      <span className="text-sm">{inv.number}</span>
                      <InvoiceStatusBadge status={inv.status} />
                    </Link>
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
        title="Delete this client?"
        description="Related jobs remain but lose a clean client link display. This cannot be undone."
        confirmLabel="Delete client"
        tone="destructive"
        onConfirm={() => {
          deleteClient(client.id);
          toast.success("Client deleted");
          router.push("/clients");
        }}
      />
    </div>
  );
}
