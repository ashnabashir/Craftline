"use client";

import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { LoadingBlock } from "@/components/layout/loading-block";
import { SectionBlock } from "@/components/craftline/section-block";
import { MoneyText } from "@/components/craftline/money-text";
import { StatStrip } from "@/components/layout/stat-strip";
import { useAppStore } from "@/store/app-store";
import { fullReportsBundle } from "@/services/reporting";
import { invoiceAgingLabel, type AgingBucket } from "@/services/invoicing";
import { expenseCategoryLabel, jobStatusLabel } from "@/domain/labels";
import type { ExpenseCategory, JobStatus } from "@/domain/types";
import { formatCents, percentFromBps } from "@/lib/money";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { dueSoonJobs } from "@/services/scheduling";
import { JobStatusBadge } from "@/components/craftline/status-badge";
import { DueDateText } from "@/components/craftline/date-text";

export default function ReportsPage() {
  const { ready, state } = useAppStore();
  if (!ready) return <LoadingBlock />;

  const reports = fullReportsBundle(state);
  const currency = state.settings.currency;
  const dueSoon = dueSoonJobs(state.jobs, 14);
  const expenseEntries = Object.entries(reports.expenses);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Reports"
        description="Pipeline, cash, inventory pressure, and labor utilization."
      />

      <StatStrip
        items={[
          { label: "Open jobs", value: String(reports.kpis.openJobs) },
          { label: "AR", value: formatCents(reports.kpis.arCents, currency) },
          {
            label: "Stock value",
            value: formatCents(reports.kpis.stockValueCents, currency),
          },
          {
            label: "Collected MTD",
            value: formatCents(reports.kpis.collectedThisMonth, currency),
          },
        ]}
      />

      <Tabs defaultValue="revenue">
        <TabsList className="flex h-auto flex-wrap gap-1">
          <TabsTrigger value="revenue">Revenue</TabsTrigger>
          <TabsTrigger value="pipeline">Pipeline</TabsTrigger>
          <TabsTrigger value="inventory">Inventory</TabsTrigger>
          <TabsTrigger value="labor">Labor</TabsTrigger>
        </TabsList>

        <TabsContent value="revenue" className="space-y-6 pt-4">
          <SectionBlock title="Invoiced vs collected">
            <div className="overflow-hidden rounded-lg border border-border/80 bg-card/70">
              <table className="w-full text-sm">
                <thead className="border-b border-border/70 bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Month</th>
                    <th className="px-4 py-3 text-right">Invoiced</th>
                    <th className="px-4 py-3 text-right">Collected</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {reports.revenue.map((row) => (
                    <tr key={row.month}>
                      <td className="px-4 py-3">{row.month}</td>
                      <td className="px-4 py-3 text-right">
                        <MoneyText amountCents={row.invoicedCents} currency={currency} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <MoneyText amountCents={row.collectedCents} currency={currency} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionBlock>

          <SectionBlock title="Aging">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {(Object.keys(reports.aging) as AgingBucket[]).map((bucket) => (
                <div key={bucket} className="craft-panel p-4">
                  <p className="text-xs uppercase text-muted-foreground">
                    {invoiceAgingLabel(bucket)}
                  </p>
                  <p className="mt-2 font-display text-lg">
                    <MoneyText amountCents={reports.aging[bucket]} currency={currency} />
                  </p>
                </div>
              ))}
            </div>
          </SectionBlock>

          <SectionBlock title="Top clients by collections">
            <ul className="divide-y divide-border/70 rounded-lg border border-border/80 bg-card/60">
              {reports.clients.slice(0, 10).map((c) => (
                <li key={c.clientId} className="flex justify-between px-4 py-3 text-sm">
                  <div>
                    <Link
                      href={`/clients/${c.clientId}`}
                      className="font-medium hover:underline"
                    >
                      {c.displayName}
                    </Link>
                    <p className="text-xs text-muted-foreground">{c.jobCount} jobs</p>
                  </div>
                  <MoneyText amountCents={c.collectedCents} currency={currency} />
                </li>
              ))}
            </ul>
          </SectionBlock>
        </TabsContent>

        <TabsContent value="pipeline" className="space-y-6 pt-4">
          <SectionBlock title="Status funnel">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(reports.pipeline.counts).map(([status, count]) => (
                <div key={status} className="craft-panel flex justify-between px-4 py-3 text-sm">
                  <span>{jobStatusLabel(status as JobStatus)}</span>
                  <span className="font-display text-lg tabular-nums">{count}</span>
                </div>
              ))}
            </div>
          </SectionBlock>
          <SectionBlock title="Job margins">
            <ul className="divide-y divide-border/70 rounded-lg border border-border/80 bg-card/60">
              {reports.margins.slice(0, 12).map((m) => (
                <li key={m.jobId} className="flex items-center justify-between px-4 py-3 text-sm">
                  <Link href={`/jobs/${m.jobId}`} className="truncate pr-3 hover:underline">
                    {m.title}
                  </Link>
                  <span className="tabular-nums text-muted-foreground">
                    {percentFromBps(m.marginBps)}
                  </span>
                </li>
              ))}
            </ul>
          </SectionBlock>
          <SectionBlock title="Due soon">
            <ul className="divide-y divide-border/70 rounded-lg border border-border/80 bg-card/60">
              {dueSoon.slice(0, 12).map((job) => (
                <li key={job.id}>
                  <Link
                    href={`/jobs/${job.id}`}
                    className="list-row flex items-center justify-between px-4 py-3"
                  >
                    <div>
                      <div className="text-sm font-medium">
                        {job.number} · {job.title}
                      </div>
                      <JobStatusBadge status={job.status} />
                    </div>
                    <DueDateText value={job.dueDate} />
                  </Link>
                </li>
              ))}
            </ul>
          </SectionBlock>
        </TabsContent>

        <TabsContent value="inventory" className="space-y-6 pt-4">
          <SectionBlock title="Material usage on jobs">
            <ul className="divide-y divide-border/70 rounded-lg border border-border/80 bg-card/60">
              {reports.materials.slice(0, 15).map((m) => (
                <li key={m.materialId} className="flex justify-between px-4 py-3 text-sm">
                  <div>
                    <p className="font-medium">{m.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {m.sku} · qty {m.quantity.toFixed(1)}
                    </p>
                  </div>
                  <MoneyText amountCents={m.extendedCents} currency={currency} />
                </li>
              ))}
            </ul>
          </SectionBlock>
          <SectionBlock title="Expense mix">
            <div className="grid gap-2 sm:grid-cols-2">
              {expenseEntries.map(([cat, cents]) => (
                <div key={cat} className="craft-panel flex justify-between px-4 py-3 text-sm">
                  <span>{expenseCategoryLabel(cat as ExpenseCategory)}</span>
                  <MoneyText amountCents={cents} currency={currency} />
                </div>
              ))}
            </div>
          </SectionBlock>
        </TabsContent>

        <TabsContent value="labor" className="space-y-6 pt-4">
          <SectionBlock title="Utilization">
            <div className="overflow-hidden rounded-lg border border-border/80 bg-card/70">
              <table className="w-full text-sm">
                <thead className="border-b border-border/70 bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Month</th>
                    <th className="px-4 py-3 text-right">Billable h</th>
                    <th className="px-4 py-3 text-right">Non-billable h</th>
                    <th className="px-4 py-3 text-right">Utilization</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {reports.labor.map((row) => (
                    <tr key={row.month}>
                      <td className="px-4 py-3">{row.month}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {row.billableHours.toFixed(1)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {row.nonBillableHours.toFixed(1)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {percentFromBps(row.utilizationBps)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionBlock>
          <SectionBlock title="Near-term cashflow">
            <ul className="divide-y divide-border/70 rounded-lg border border-border/80 bg-card/60">
              {reports.cashflow.map((row) => (
                <li key={row.weekLabel} className="flex justify-between px-4 py-3 text-sm">
                  <span>{row.weekLabel}</span>
                  <MoneyText amountCents={row.netCents} currency={currency} signed />
                </li>
              ))}
            </ul>
          </SectionBlock>
        </TabsContent>
      </Tabs>
    </div>
  );
}
