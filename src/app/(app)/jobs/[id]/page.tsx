"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { NotFoundPanel } from "@/components/craftline/not-found-panel";
import { SectionBlock } from "@/components/craftline/section-block";
import { BomEditor } from "@/components/craftline/bom-editor";
import { JobStatusSelect } from "@/components/craftline/job-status-select";
import { PriorityPips } from "@/components/craftline/priority-pips";
import { MoneyText } from "@/components/craftline/money-text";
import { DateText } from "@/components/craftline/date-text";
import { ConfirmDialog } from "@/components/craftline/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useAppStore } from "@/store/app-store";
import { nowISO } from "@/lib/dates";
import { formatMinutes } from "@/lib/dates";
import { costBom, estimateJobCosts } from "@/services/costing";
import type { Job, JobStatus } from "@/domain/types";

export default function JobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { state, saveJob, deleteJob, logActivity } = useAppStore();
  const router = useRouter();
  const job = state.jobs.find((j) => j.id === id);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const client = state.clients.find((c) => c.id === job?.clientId);
  const currency = state.settings.currency;
  const materialsById = useMemo(
    () => new Map(state.materials.map((m) => [m.id, m])),
    [state.materials]
  );

  const timeForJob = useMemo(
    () => state.timeEntries.filter((t) => t.jobId === id),
    [state.timeEntries, id]
  );
  const quotes = useMemo(() => state.quotes.filter((q) => q.jobId === id), [state.quotes, id]);
  const invoices = useMemo(() => state.invoices.filter((i) => i.jobId === id), [state.invoices, id]);

  if (!job) {
    return <NotFoundPanel entity="Job" backHref="/jobs" backLabel="Back to jobs" />;
  }

  const current: Job = job;
  const bom = costBom(current.bom, materialsById, { markupBps: current.markupBps });
  const costs = estimateJobCosts(current, materialsById, timeForJob);
  const loggedMinutes = timeForJob.reduce((s, t) => s + t.minutes, 0);

  function patch(partial: Partial<Job>) {
    const next: Job = {
      ...current,
      ...partial,
      id: current.id,
      updatedAt: nowISO(),
    };
    saveJob(next);
  }

  function setStatus(status: JobStatus) {
    patch({ status });
    logActivity({
      kind: "status_change",
      entityType: "job",
      entityId: current.id,
      summary: `Job ${current.number} → ${status}`,
    });
    toast.success("Status updated");
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <PageHeader
        title={`${job.number} · ${job.title}`}
        description={client ? `Client: ${client.displayName}` : "No client linked"}
        breadcrumb={<Link href="/jobs">Jobs</Link>}
        actions={
          <>
            <JobStatusSelect value={job.status} onChange={setStatus} />
            <Button variant="destructive" onClick={() => setConfirmDelete(true)}>Delete</Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-lg border bg-card/70 p-3">
          <div className="text-xs uppercase text-muted-foreground">Material cost</div>
          <div className="font-display text-lg font-semibold">
            <MoneyText amountCents={costs.materialCostCents} currency={currency} />
          </div>
        </div>
        <div className="rounded-lg border bg-card/70 p-3">
          <div className="text-xs uppercase text-muted-foreground">Labor cost</div>
          <div className="font-display text-lg font-semibold">
            <MoneyText amountCents={costs.laborCostCents} currency={currency} />
          </div>
        </div>
        <div className="rounded-lg border bg-card/70 p-3">
          <div className="text-xs uppercase text-muted-foreground">BOM sell</div>
          <div className="font-display text-lg font-semibold">
            <MoneyText amountCents={bom.materialSellCents} currency={currency} />
          </div>
        </div>
        <div className="rounded-lg border bg-card/70 p-3">
          <div className="text-xs uppercase text-muted-foreground">Time logged</div>
          <div className="font-display text-lg font-semibold">{formatMinutes(loggedMinutes)}</div>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-6">
          <form
            className="space-y-4 rounded-lg border border-border/80 bg-card/70 p-5"
            onSubmit={(e) => {
              e.preventDefault();
              toast.success("Job saved");
              logActivity({
                kind: "updated",
                entityType: "job",
                entityId: job.id,
                summary: `Updated job ${job.number}`,
              });
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Title</Label>
                <Input value={job.title} onChange={(e) => patch({ title: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Due date</Label>
                <Input type="date" value={job.dueDate} onChange={(e) => patch({ dueDate: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Location</Label>
                <Input value={job.location} onChange={(e) => patch({ location: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Estimated hours</Label>
                <Input
                  type="number"
                  value={job.estimatedHours}
                  onChange={(e) => patch({ estimatedHours: Number(e.target.value) || 0 })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Priority</Label>
                <PriorityPips value={job.priority} onChange={(priority) => patch({ priority })} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Description</Label>
                <Textarea
                  value={job.description}
                  onChange={(e) => patch({ description: e.target.value })}
                  rows={4}
                />
              </div>
            </div>
            <Button type="submit">Save job</Button>
          </form>

          <BomEditor
            lines={job.bom}
            materials={state.materials}
            currency={currency}
            onChange={(bomLines) => patch({ bom: bomLines })}
          />
        </div>

        <div className="space-y-6">
          <SectionBlock title="Stages" description="Shop workflow for this ticket.">
            <ul className="space-y-2">
              {job.stages.length === 0 ? (
                <li className="text-sm text-muted-foreground">No stages configured.</li>
              ) : (
                job.stages
                  .slice()
                  .sort((a, b) => a.sortOrder - b.sortOrder)
                  .map((stage) => (
                    <li key={stage.id} className="rounded-md border border-border/70 bg-card/60 px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">{stage.name}</span>
                        <select
                          className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                          value={stage.status}
                          onChange={(e) => {
                            const status = e.target.value as typeof stage.status;
                            patch({
                              stages: job.stages.map((s) =>
                                s.id === stage.id ? { ...s, status } : s
                              ),
                            });
                          }}
                        >
                          <option value="pending">Pending</option>
                          <option value="active">Active</option>
                          <option value="done">Done</option>
                          <option value="skipped">Skipped</option>
                        </select>
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        Est {stage.estimatedHours}h · Actual {stage.actualHours}h
                      </div>
                    </li>
                  ))
              )}
            </ul>
          </SectionBlock>

          <SectionBlock title="Related quotes">
            <ul className="divide-y rounded-lg border bg-card/60">
              {quotes.length === 0 ? (
                <li className="px-3 py-3 text-sm text-muted-foreground">None linked.</li>
              ) : (
                quotes.map((q) => (
                  <li key={q.id}>
                    <Link href={`/quotes/${q.id}`} className="list-row block px-3 py-2 text-sm">
                      {q.number} · {q.title}
                    </Link>
                  </li>
                ))
              )}
            </ul>
          </SectionBlock>

          <SectionBlock title="Related invoices">
            <ul className="divide-y rounded-lg border bg-card/60">
              {invoices.length === 0 ? (
                <li className="px-3 py-3 text-sm text-muted-foreground">None linked.</li>
              ) : (
                invoices.map((inv) => (
                  <li key={inv.id}>
                    <Link href={`/invoices/${inv.id}`} className="list-row block px-3 py-2 text-sm">
                      {inv.number} · {inv.title}
                    </Link>
                  </li>
                ))
              )}
            </ul>
          </SectionBlock>

          <SectionBlock title="Recent time">
            <ul className="divide-y rounded-lg border bg-card/60">
              {timeForJob.length === 0 ? (
                <li className="px-3 py-3 text-sm text-muted-foreground">No time logged.</li>
              ) : (
                timeForJob.slice(0, 6).map((t) => (
                  <li key={t.id} className="px-3 py-2 text-sm">
                    <div className="font-medium">{t.workerName} · {formatMinutes(t.minutes)}</div>
                    <DateText value={t.startedAt} withTime className="text-xs text-muted-foreground" />
                  </li>
                ))
              )}
            </ul>
            <Button asChild size="sm" variant="outline" className="mt-2">
              <Link href="/time">Log time</Link>
            </Button>
          </SectionBlock>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this job?"
        description="BOM, stages, and links on this ticket will be removed from the workspace."
        confirmLabel="Delete job"
        tone="destructive"
        onConfirm={() => {
          deleteJob(job.id);
          toast.success("Job deleted");
          router.push("/jobs");
        }}
      />
    </div>
  );
}
