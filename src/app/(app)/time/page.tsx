"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/layout/empty-state";
import { SearchField } from "@/components/craftline/search-field";
import { FilterBar } from "@/components/craftline/filter-bar";
import { MoneyText } from "@/components/craftline/money-text";
import { DateText } from "@/components/craftline/date-text";
import { SectionBlock } from "@/components/craftline/section-block";
import { StatStrip } from "@/components/layout/stat-strip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAppStore } from "@/store/app-store";
import { WORKER_NAMES } from "@/domain/constants";
import { newId } from "@/lib/ids";
import { formatMinutes, nowISO } from "@/lib/dates";
import { matchesQuery } from "@/hooks/use-filtered-list";
import type { TimeEntry } from "@/domain/types";

export default function TimePage() {
  const { state, saveTime, deleteTime, logActivity } = useAppStore();
  const [query, setQuery] = useState("");
  const [jobId, setJobId] = useState(state.jobs[0]?.id ?? "");
  const [workerName, setWorkerName] = useState<string>(WORKER_NAMES[0] ?? "Shop lead");
  const [minutes, setMinutes] = useState("60");
  const [billable, setBillable] = useState(true);
  const [notes, setNotes] = useState("");
  const currency = state.settings.currency;
  const jobs = useMemo(() => new Map(state.jobs.map((j) => [j.id, j])), [state.jobs]);

  const rows = useMemo(() => {
    return state.timeEntries
      .filter((t) =>
        matchesQuery(query, t.workerName, t.notes, jobs.get(t.jobId)?.title, jobs.get(t.jobId)?.number)
      )
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  }, [state.timeEntries, query, jobs]);

  const totalMinutes = rows.reduce((s, t) => s + t.minutes, 0);
  const billableMinutes = rows.filter((t) => t.billable).reduce((s, t) => s + t.minutes, 0);
  const billableValue = rows
    .filter((t) => t.billable)
    .reduce((s, t) => s + Math.round((t.minutes / 60) * t.hourlyRateCents), 0);

  function addEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!jobId) {
      toast.error("Select a job");
      return;
    }
    const entry: TimeEntry = {
      id: newId(),
      jobId,
      workerName,
      startedAt: nowISO(),
      minutes: Number(minutes) || 0,
      billable,
      hourlyRateCents: state.settings.defaultLaborRateCents,
      notes,
      createdAt: nowISO(),
    };
    saveTime(entry);
    logActivity({
      kind: "time_logged",
      entityType: "time",
      entityId: entry.id,
      summary: `Logged ${formatMinutes(entry.minutes)} on ${jobs.get(jobId)?.number ?? "job"}`,
    });
    setNotes("");
    toast.success("Time logged");
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <PageHeader
        title="Time"
        description="Shop labor entries for fabrication, finishing, and install support."
      />
      <StatStrip
        items={[
          { label: "Entries shown", value: rows.length },
          { label: "Total time", value: formatMinutes(totalMinutes) },
          { label: "Billable", value: formatMinutes(billableMinutes), tone: "forest" },
          {
            label: "Billable value",
            value: <MoneyText amountCents={billableValue} currency={currency} />,
            tone: "brass",
          },
        ]}
      />

      <div className="grid gap-8 lg:grid-cols-[1fr_1.2fr]">
        <SectionBlock title="Log time" description={`Rate defaults to studio labor (${state.settings.defaultLaborRateCents / 100}/hr).`}>
          <form onSubmit={addEntry} className="space-y-3 rounded-lg border bg-card/70 p-4">
            <div className="space-y-1.5">
              <Label>Job</Label>
              <Select value={jobId} onValueChange={setJobId}>
                <SelectTrigger><SelectValue placeholder="Select job" /></SelectTrigger>
                <SelectContent>
                  {state.jobs.map((j) => (
                    <SelectItem key={j.id} value={j.id}>{j.number} · {j.title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Worker</Label>
              <Select value={workerName} onValueChange={setWorkerName}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(WORKER_NAMES as readonly string[]).map((w) => (
                    <SelectItem key={w} value={w}>{w}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Minutes</Label>
              <Input type="number" min={1} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
            </div>
            <div className="flex items-center gap-3">
              <Switch checked={billable} onCheckedChange={setBillable} id="billable" />
              <Label htmlFor="billable">Billable</Label>
            </div>
            <div className="space-y-1.5">
              <Label>Notes</Label>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
            </div>
            <Button type="submit">Log entry</Button>
          </form>
        </SectionBlock>

        <div>
          <FilterBar>
            <SearchField value={query} onChange={setQuery} placeholder="Search time entries…" />
          </FilterBar>
          {rows.length === 0 ? (
            <EmptyState title="No time entries" description="Log bench hours against open jobs." />
          ) : (
            <ul className="divide-y overflow-hidden rounded-lg border bg-card/60">
              {rows.slice(0, 40).map((t) => (
                <li key={t.id} className="list-row flex items-start justify-between gap-3 px-4 py-3">
                  <div>
                    <div className="text-sm font-medium">
                      {t.workerName} · {formatMinutes(t.minutes)}
                      {t.billable ? "" : " · non-billable"}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {jobs.get(t.jobId)?.number} · {jobs.get(t.jobId)?.title}
                    </div>
                    {t.notes ? <p className="mt-1 text-xs text-muted-foreground">{t.notes}</p> : null}
                    <DateText value={t.startedAt} withTime className="mt-1 block text-xs text-muted-foreground" />
                  </div>
                  <div className="text-right">
                    <MoneyText
                      amountCents={Math.round((t.minutes / 60) * t.hourlyRateCents)}
                      currency={currency}
                      className="text-sm"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="mt-1"
                      onClick={() => {
                        deleteTime(t.id);
                        toast.success("Entry removed");
                      }}
                    >
                      Remove
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
