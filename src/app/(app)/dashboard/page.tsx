"use client";

import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { StatStrip } from "@/components/layout/stat-strip";
import { SectionBlock } from "@/components/craftline/section-block";
import { ActivityFeed } from "@/components/craftline/activity-feed";
import { JobStatusBadge } from "@/components/craftline/status-badge";
import { MoneyText } from "@/components/craftline/money-text";
import { DueDateText } from "@/components/craftline/date-text";
import { PriorityPips } from "@/components/craftline/priority-pips";
import { Button } from "@/components/ui/button";
import { useAppStore } from "@/store/app-store";
import { dashboardKpis, pipelineReport } from "@/services/reporting";
import { dueSoonJobs } from "@/services/scheduling";
import { filterLowStock } from "@/services/inventory";
import { JOB_STATUS_LABELS } from "@/domain/labels";
import { PIPELINE_ACTIVE_STATUSES } from "@/domain/constants";

export default function DashboardPage() {
  const { state } = useAppStore();
  const kpis = dashboardKpis(state);
  const pipeline = pipelineReport(state.jobs);
  const dueSoon = dueSoonJobs(state.jobs, 14).slice(0, 8);
  const lowStock = filterLowStock(state.materials).slice(0, 8);
  const currency = state.settings.currency;
  const clientMap = new Map(state.clients.map((c) => [c.id, c]));

  const activeJobs = state.jobs
    .filter((j) => (PIPELINE_ACTIVE_STATUSES as readonly string[]).includes(j.status))
    .slice(0, 6);

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <PageHeader
        title="Dashboard"
        description={`Shop overview for ${state.settings.name} — open work, receivables, and floor readiness.`}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/jobs/new">New job</Link>
            </Button>
            <Button asChild>
              <Link href="/quotes/new">New quote</Link>
            </Button>
          </>
        }
      />

      <StatStrip
        items={[
          { label: "Open jobs", value: kpis.openJobs, hint: "Active pipeline", tone: "forest" },
          { label: "Due soon", value: kpis.dueSoon, hint: "Overdue + next 14 days", tone: "brass" },
          {
            label: "Accounts receivable",
            value: <MoneyText amountCents={kpis.arCents} currency={currency} />,
            hint: "Open invoices",
            tone: "rose",
          },
          {
            label: "Collected this month",
            value: <MoneyText amountCents={kpis.collectedThisMonth} currency={currency} />,
            hint: "Payments received",
          },
          {
            label: "Low stock SKUs",
            value: kpis.lowStock,
            hint: "At or below reorder",
            tone: kpis.lowStock > 0 ? "rose" : "default",
          },
          {
            label: "Stock value",
            value: <MoneyText amountCents={kpis.stockValueCents} currency={currency} />,
            hint: "On-hand inventory",
          },
          { label: "Active clients", value: kpis.activeClients },
          {
            label: "Avg priority",
            value: pipeline.avgPriority || "—",
            hint: "Across active jobs",
          },
        ]}
      />

      <div className="grid gap-8 lg:grid-cols-2">
        <SectionBlock
          title="Pipeline"
          description="Where work sits across the shop floor."
          actions={
            <Button asChild size="sm" variant="outline">
              <Link href="/jobs">View jobs</Link>
            </Button>
          }
        >
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {(PIPELINE_ACTIVE_STATUSES as readonly string[]).map((status) => (
              <li
                key={status}
                className="rounded-md border border-border/70 bg-card/60 px-3 py-2"
              >
                <div className="text-xs text-muted-foreground">
                  {JOB_STATUS_LABELS[status as keyof typeof JOB_STATUS_LABELS]?.label ?? status}
                </div>
                <div className="font-display text-xl font-semibold tabular-nums">
                  {pipeline.counts[status] ?? 0}
                </div>
              </li>
            ))}
          </ul>
          <ul className="mt-4 divide-y divide-border/70 overflow-hidden rounded-lg border border-border/80 bg-card/60">
            {activeJobs.length === 0 ? (
              <li className="px-4 py-6 text-sm text-muted-foreground">No active jobs yet.</li>
            ) : (
              activeJobs.map((job) => (
                <li key={job.id}>
                  <Link
                    href={`/jobs/${job.id}`}
                    className="list-row flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">
                        {job.number} · {job.title}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {clientMap.get(job.clientId)?.displayName ?? "Client"}
                      </div>
                    </div>
                    <JobStatusBadge status={job.status} />
                  </Link>
                </li>
              ))
            )}
          </ul>
        </SectionBlock>

        <SectionBlock title="Due soon" description="Overdue jobs and deliveries due in the next two weeks.">
          <ul className="divide-y divide-border/70 overflow-hidden rounded-lg border border-border/80 bg-card/60">
            {dueSoon.length === 0 ? (
              <li className="px-4 py-6 text-sm text-muted-foreground">Nothing due soon.</li>
            ) : (
              dueSoon.map((job) => (
                <li key={job.id}>
                  <Link
                    href={`/jobs/${job.id}`}
                    className="list-row flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{job.title}</div>
                      <PriorityPips value={job.priority} readOnly className="mt-1" />
                    </div>
                    <DueDateText value={job.dueDate} />
                  </Link>
                </li>
              ))
            )}
          </ul>
        </SectionBlock>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        <SectionBlock
          title="Low stock"
          description="Materials at or below reorder point."
          actions={
            <Button asChild size="sm" variant="outline">
              <Link href="/materials">Inventory</Link>
            </Button>
          }
        >
          <ul className="divide-y divide-border/70 overflow-hidden rounded-lg border border-border/80 bg-card/60">
            {lowStock.length === 0 ? (
              <li className="px-4 py-6 text-sm text-muted-foreground">Stock levels look healthy.</li>
            ) : (
              lowStock.map((m) => (
                <li key={m.id}>
                  <Link
                    href={`/materials/${m.id}`}
                    className="list-row flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div>
                      <div className="text-sm font-medium">{m.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {m.sku} · on hand {m.onHand} / reorder {m.reorderPoint}
                      </div>
                    </div>
                    <MoneyText amountCents={m.unitCostCents} currency={currency} muted />
                  </Link>
                </li>
              ))
            )}
          </ul>
        </SectionBlock>

        <SectionBlock title="Recent activity" description="Latest shop events across jobs, money, and materials.">
          <ActivityFeed events={state.activity} limit={12} />
        </SectionBlock>
      </div>
    </div>
  );
}
