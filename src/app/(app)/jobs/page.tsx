"use client";

import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/layout/empty-state";
import { LoadingBlock } from "@/components/layout/loading-block";
import { SearchField } from "@/components/craftline/search-field";
import { JobStatusBadge } from "@/components/craftline/status-badge";
import { DateText } from "@/components/craftline/date-text";
import { PriorityPips } from "@/components/craftline/priority-pips";
import { useAppStore } from "@/store/app-store";
import { Button } from "@/components/ui/button";
import { JOB_STATUS_ORDER, jobStatusLabel } from "@/domain/labels";
import type { JobStatus } from "@/domain/types";

function JobsPageInner() {
  const { ready, state } = useAppStore();
  const params = useSearchParams();
  const statusParam = params.get("status") as JobStatus | null;
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<JobStatus | "all">(statusParam ?? "all");

  const jobs = useMemo(() => {
    const query = q.trim().toLowerCase();
    return state.jobs
      .filter((j) => (status === "all" ? true : j.status === status))
      .filter((j) => {
        if (!query) return true;
        return `${j.number} ${j.title} ${j.description} ${j.tags.join(" ")}`
          .toLowerCase()
          .includes(query);
      })
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [state.jobs, q, status]);

  if (!ready) return <LoadingBlock />;

  const clientName = (id: string) =>
    state.clients.find((c) => c.id === id)?.displayName ?? "Unknown client";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Jobs"
        description="Commissions moving through the shop."
        actions={
          <Button asChild>
            <Link href="/jobs/new">New job</Link>
          </Button>
        }
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchField value={q} onChange={setQ} placeholder="Search jobs…" />
        <select
          className="h-10 rounded-md border border-input bg-background px-3 text-sm"
          value={status}
          onChange={(e) => setStatus(e.target.value as JobStatus | "all")}
        >
          <option value="all">All statuses</option>
          {JOB_STATUS_ORDER.map((s) => (
            <option key={s} value={s}>
              {jobStatusLabel(s)}
            </option>
          ))}
        </select>
      </div>
      {jobs.length === 0 ? (
        <EmptyState title="No jobs found" description="Adjust filters or create a new job." />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border/80 bg-card/70">
          <table className="w-full text-sm">
            <thead className="border-b border-border/70 bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Job</th>
                <th className="hidden px-4 py-3 md:table-cell">Client</th>
                <th className="px-4 py-3">Status</th>
                <th className="hidden px-4 py-3 sm:table-cell">Due</th>
                <th className="hidden px-4 py-3 lg:table-cell">Priority</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {jobs.map((job) => (
                <tr key={job.id} className="list-row">
                  <td className="px-4 py-3">
                    <Link href={`/jobs/${job.id}`} className="font-medium hover:underline">
                      {job.title}
                    </Link>
                    <p className="text-xs text-muted-foreground">{job.number}</p>
                  </td>
                  <td className="hidden px-4 py-3 md:table-cell">{clientName(job.clientId)}</td>
                  <td className="px-4 py-3">
                    <JobStatusBadge status={job.status} />
                  </td>
                  <td className="hidden px-4 py-3 sm:table-cell">
                    <DateText value={job.dueDate} />
                  </td>
                  <td className="hidden px-4 py-3 lg:table-cell">
                    <PriorityPips value={job.priority} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function JobsPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading jobs…" />}>
      <JobsPageInner />
    </Suspense>
  );
}
