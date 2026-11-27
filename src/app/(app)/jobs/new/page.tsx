"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { LoadingBlock } from "@/components/layout/loading-block";
import { ClientPicker } from "@/components/craftline/client-picker";
import { PriorityPips } from "@/components/craftline/priority-pips";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useAppStore } from "@/store/app-store";
import { buildStagesFromTemplate, listStageTemplateOptions } from "@/domain/constants";
import { newId, nextSequential } from "@/lib/ids";
import { addDaysISO, nowISO, todayISO } from "@/lib/dates";
import { requireNonEmpty } from "@/lib/validators";
import type { Job } from "@/domain/types";

function stages() {
  const options = listStageTemplateOptions();
  const templateId = options[0]?.id;
  if (!templateId) return [];
  return buildStagesFromTemplate(templateId);
}

function NewJobForm() {
  const { state, saveJob, logActivity } = useAppStore();
  const router = useRouter();
  const params = useSearchParams();
  const [title, setTitle] = useState("");
  const [clientId, setClientId] = useState(params.get("clientId") ?? state.clients[0]?.id ?? "");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState(addDaysISO(todayISO(), 28));
  const [priority, setPriority] = useState<1 | 2 | 3 | 4 | 5>(3);
  const [estimatedHours, setEstimatedHours] = useState("24");
  const [location, setLocation] = useState("Main bench");
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const err = requireNonEmpty(title, "Title") || requireNonEmpty(clientId, "Client");
    if (err) {
      setError(err);
      return;
    }
    const stamp = nowISO();
    const job: Job = {
      id: newId(),
      number: nextSequential(
        state.jobs.map((j) => j.number),
        "JOB"
      ),
      title: title.trim(),
      clientId,
      status: "inquiry",
      description: description.trim(),
      dueDate,
      priority,
      estimatedHours: Number(estimatedHours) || 0,
      laborRateCents: state.settings.defaultLaborRateCents,
      markupBps: state.settings.defaultMarkupBps,
      stages: stages(),
      bom: [],
      tags: [],
      location,
      createdAt: stamp,
      updatedAt: stamp,
    };
    saveJob(job);
    logActivity({
      kind: "created",
      entityType: "job",
      entityId: job.id,
      summary: `Created job ${job.number} · ${job.title}`,
    });
    toast.success(`Job ${job.number} created`);
    router.push(`/jobs/${job.id}`);
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="New job"
        description="Open a workshop job ticket."
        breadcrumb={<Link href="/jobs">Jobs</Link>}
      />
      <form
        onSubmit={submit}
        className="space-y-5 rounded-lg border border-border/80 bg-card/70 p-5"
      >
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <div className="space-y-1.5">
          <Label>Title</Label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Walnut dining table"
          />
        </div>
        <div className="space-y-1.5">
          <Label>Client</Label>
          <ClientPicker clients={state.clients} value={clientId} onChange={setClientId} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Due date</Label>
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Estimated hours</Label>
            <Input
              type="number"
              min={0}
              value={estimatedHours}
              onChange={(e) => setEstimatedHours(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Shop location</Label>
            <Input value={location} onChange={(e) => setLocation(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Priority</Label>
            <PriorityPips value={priority} onChange={setPriority} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>Description</Label>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={5}
          />
        </div>
        <div className="flex gap-2">
          <Button type="submit">Create job</Button>
          <Button type="button" variant="outline" asChild>
            <Link href="/jobs">Cancel</Link>
          </Button>
        </div>
      </form>
    </div>
  );
}

export default function NewJobPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Loading job form…" />}>
      <NewJobForm />
    </Suspense>
  );
}
