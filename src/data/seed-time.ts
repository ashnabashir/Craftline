import type { Job, TimeEntry } from "@/domain/types";
import { seedAnchorISO } from "@/data/seed-anchor";
import { buildSeedJobs } from "@/data/seed-jobs";

function tsFrom(anchor: string, days: number, hour: number, minute = 0): string {
  const d = new Date(anchor);
  d.setUTCDate(d.getUTCDate() + days);
  d.setUTCHours(hour, minute, 0, 0);
  return d.toISOString();
}

const WORKERS = [
  "Jonah Hartwell",
  "Elena Voss",
  "Marcus Okoye",
  "Priya Chen",
  "Theo Brennan",
  "Ava Sato",
  "Kai Nguyen",
  "Sienna Alvarez",
  "Owen Kline",
  "Nora Mercer",
];

/**
 * Build time entries across jobs that are in or past production.
 */
export function buildSeedTimeEntries(
  anchor: string = seedAnchorISO(),
  jobs: Job[] = buildSeedJobs(anchor)
): TimeEntry[] {
  const entries: TimeEntry[] = [];
  const activeJobs = jobs.filter((j) =>
    [
      "approved",
      "in_production",
      "finishing",
      "ready",
      "delivered",
      "invoiced",
      "paid",
      "on_hold",
    ].includes(j.status)
  );
  let n = 0;
  for (const job of activeJobs) {
    const sessions = 2 + (parseInt(job.id.slice(-2), 10) % 4);
    for (let s = 0; s < sessions; s++) {
      n++;
      const stage = job.stages[Math.min(s + 1, job.stages.length - 1)];
      const dayOffset = -40 + parseInt(job.id.slice(-2), 10) * 2 + s;
      const startHour = 8 + (s % 3) * 3;
      const minutes = [90, 120, 180, 240, 300][(n + s) % 5];
      const startedAt = tsFrom(anchor, dayOffset, startHour, 0);
      const ended = new Date(startedAt);
      ended.setUTCMinutes(ended.getUTCMinutes() + minutes);
      entries.push({
        id: `time-${String(n).padStart(3, "0")}`,
        jobId: job.id,
        stageId: stage?.id,
        workerName: WORKERS[n % WORKERS.length],
        startedAt,
        endedAt: ended.toISOString(),
        minutes,
        billable: n % 9 !== 0,
        hourlyRateCents: job.laborRateCents,
        notes:
          s === 0 ? "Primary build session" : n % 4 === 0 ? "Detail / sanding" : "Continue fabrication",
        createdAt: ended.toISOString(),
      });
    }
  }

  const production = jobs.filter(
    (j) => j.status === "in_production" || j.status === "finishing"
  );
  let p = 0;
  while (entries.length < 85 && production.length > 0) {
    const job = production[p % production.length];
    p++;
    n++;
    const stage = job.stages.find((st) => st.status === "active") ?? job.stages[2];
    const minutes = 150 + (n % 5) * 30;
    const startedAt = tsFrom(anchor, -20 + (n % 18), 9 + (n % 6), 15);
    const ended = new Date(startedAt);
    ended.setUTCMinutes(ended.getUTCMinutes() + minutes);
    entries.push({
      id: `time-${String(n).padStart(3, "0")}`,
      jobId: job.id,
      stageId: stage?.id,
      workerName: WORKERS[n % WORKERS.length],
      startedAt,
      endedAt: ended.toISOString(),
      minutes,
      billable: true,
      hourlyRateCents: job.laborRateCents,
      notes: "Additional logged shop time",
      createdAt: ended.toISOString(),
    });
  }
  return entries;
}

export const seedTimeEntries: TimeEntry[] = buildSeedTimeEntries();
