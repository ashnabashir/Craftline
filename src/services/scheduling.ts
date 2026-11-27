import type { Job, JobStage, TimeEntry } from "@/domain/types";
import {
  CAPACITY_OVERLOAD_BPS,
  CAPACITY_WARNING_BPS,
  DEFAULT_SHOP_HOURS_PER_DAY,
  DUE_DATE_RISK,
} from "@/domain/constants";
import {
  addDaysISO,
  daysInRange,
  daysUntil,
  formatMinutes,
  todayISO,
} from "@/lib/dates";
import {
  addDays,
  differenceInCalendarDays,
  format,
  isValid,
  parseISO,
  startOfDay,
} from "date-fns";

export type StageStatus = JobStage["status"];

export interface ScheduledStage {
  jobId: string;
  jobNumber: string;
  jobTitle: string;
  stageId: string;
  stageName: string;
  sortOrder: number;
  status: StageStatus;
  estimatedHours: number;
  actualHours: number;
  remainingHours: number;
  plannedStart: string;
  plannedEnd: string;
  location: string;
  priority: Job["priority"];
}

export interface DayCapacity {
  date: string;
  capacityHours: number;
  bookedHours: number;
  remainingHours: number;
  utilizationBps: number;
  isOverloaded: boolean;
  isWarning: boolean;
  jobIds: string[];
}

export interface OverloadWindow {
  start: string;
  end: string;
  peakUtilizationBps: number;
  days: DayCapacity[];
}

export type DueDateRiskLevel = "safe" | "watch" | "critical" | "overdue" | "unknown";

export interface DueDateRisk {
  jobId: string;
  dueDate: string;
  daysRemaining: number;
  remainingHours: number;
  availableShopHours: number;
  riskLevel: DueDateRiskLevel;
  score: number;
  rationale: string;
}

export interface CriticalPathResult {
  jobId: string;
  stages: Array<{
    stageId: string;
    name: string;
    sortOrder: number;
    estimatedHours: number;
    remainingHours: number;
    isOnCriticalPath: boolean;
    earliestStartOffsetHours: number;
    earliestFinishOffsetHours: number;
  }>;
  totalHours: number;
  remainingHours: number;
  bottleneckStageId: string | null;
}

export interface CalendarEvent {
  id: string;
  jobId: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  location: string;
  status: Job["status"];
  priority: Job["priority"];
  kind: "job" | "stage" | "delivery";
  colorHint: "neutral" | "info" | "warning" | "danger" | "success";
}

export interface LocationConflict {
  location: string;
  date: string;
  jobIds: string[];
  jobs: Array<{ id: string; number: string; title: string }>;
}

export interface SuggestedSchedule {
  jobId: string;
  suggestedStart: string;
  suggestedEnd: string;
  stages: ScheduledStage[];
  feasible: boolean;
  reason: string;
}

function clampHours(n: number): number {
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100) / 100;
}

function isActiveJob(job: Job): boolean {
  return !["cancelled", "paid"].includes(job.status);
}

function stageRemainingHours(stage: JobStage): number {
  if (stage.status === "done" || stage.status === "skipped") return 0;
  return clampHours(Math.max(0, stage.estimatedHours - stage.actualHours));
}

export function jobRemainingHours(job: Job): number {
  if (!job.stages?.length) {
    return clampHours(job.estimatedHours);
  }
  return clampHours(
    job.stages.reduce((sum, s) => sum + stageRemainingHours(s), 0)
  );
}

export function jobEstimatedHours(job: Job): number {
  if (job.estimatedHours > 0) return clampHours(job.estimatedHours);
  return clampHours(
    (job.stages ?? []).reduce((sum, s) => sum + clampHours(s.estimatedHours), 0)
  );
}

export function sortStages(stages: JobStage[]): JobStage[] {
  return [...(stages ?? [])].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
}

export function nextStage(job: Job): JobStage | null {
  const stages = sortStages(job.stages ?? []);
  return (
    stages.find((s) => s.status === "active") ??
    stages.find((s) => s.status === "pending") ??
    null
  );
}

export function advanceStage(
  stages: JobStage[],
  stageId: string
): { stages: JobStage[]; changed: boolean; reason?: string } {
  const sorted = sortStages(stages);
  const index = sorted.findIndex((s) => s.id === stageId);
  if (index < 0) return { stages, changed: false, reason: "Stage not found" };
  const target = sorted[index];
  if (target.status === "done") {
    return { stages: sorted, changed: false, reason: "Stage already done" };
  }
  if (target.status === "skipped") {
    return { stages: sorted, changed: false, reason: "Stage was skipped" };
  }

  const next = sorted.map((s, i) => {
    if (i === index) {
      return { ...s, status: "done" as const };
    }
    if (i === index + 1 && s.status === "pending") {
      return { ...s, status: "active" as const };
    }
    return s;
  });
  return { stages: next, changed: true };
}

export function activateStage(
  stages: JobStage[],
  stageId: string
): { stages: JobStage[]; changed: boolean; reason?: string } {
  const sorted = sortStages(stages);
  const index = sorted.findIndex((s) => s.id === stageId);
  if (index < 0) return { stages, changed: false, reason: "Stage not found" };
  const next = sorted.map((s, i) => {
    if (i === index) return { ...s, status: "active" as const };
    if (s.status === "active") return { ...s, status: "pending" as const };
    return s;
  });
  return { stages: next, changed: true };
}

export function skipStage(
  stages: JobStage[],
  stageId: string
): { stages: JobStage[]; changed: boolean } {
  const sorted = sortStages(stages);
  const index = sorted.findIndex((s) => s.id === stageId);
  if (index < 0) return { stages, changed: false };
  const next = sorted.map((s, i) => {
    if (i !== index) return s;
    return { ...s, status: "skipped" as const };
  });
  if (index + 1 < next.length && next[index + 1].status === "pending") {
    next[index + 1] = { ...next[index + 1], status: "active" };
  }
  return { stages: next, changed: true };
}

export function reorderStages(stages: JobStage[], orderedIds: string[]): JobStage[] {
  const byId = new Map(stages.map((s) => [s.id, s]));
  const result: JobStage[] = [];
  orderedIds.forEach((id, index) => {
    const stage = byId.get(id);
    if (stage) {
      result.push({ ...stage, sortOrder: index });
      byId.delete(id);
    }
  });
  for (const leftover of byId.values()) {
    result.push({ ...leftover, sortOrder: result.length });
  }
  return result;
}

export function workingDaysBetween(
  startISO: string,
  endISO: string,
  weekStartsOn: 0 | 1 = 1
): string[] {
  const days = daysInRange(startISO, endISO);
  return days.filter((d) => {
    const date = parseISO(d);
    if (!isValid(date)) return false;
    const dow = date.getDay();
    if (weekStartsOn === 1) return dow !== 0 && dow !== 6;
    return dow !== 5 && dow !== 6;
  });
}

export function shopCapacityHours(
  dateISO: string,
  hoursPerDay = DEFAULT_SHOP_HOURS_PER_DAY,
  weekStartsOn: 0 | 1 = 1,
  holidays: string[] = []
): number {
  if (holidays.includes(dateISO)) return 0;
  const days = workingDaysBetween(dateISO, dateISO, weekStartsOn);
  return days.length ? clampHours(hoursPerDay) : 0;
}

export function buildCapacityCalendar(input: {
  startISO: string;
  endISO: string;
  jobs: Job[];
  hoursPerDay?: number;
  weekStartsOn?: 0 | 1;
  holidays?: string[];
  allocations?: Array<{ jobId: string; date: string; hours: number }>;
}): DayCapacity[] {
  const hoursPerDay = input.hoursPerDay ?? DEFAULT_SHOP_HOURS_PER_DAY;
  const weekStartsOn = input.weekStartsOn ?? 1;
  const holidays = input.holidays ?? [];
  const days = daysInRange(input.startISO, input.endISO);
  const booked = new Map<string, { hours: number; jobIds: Set<string> }>();

  if (input.allocations?.length) {
    for (const alloc of input.allocations) {
      const entry = booked.get(alloc.date) ?? { hours: 0, jobIds: new Set() };
      entry.hours += clampHours(alloc.hours);
      entry.jobIds.add(alloc.jobId);
      booked.set(alloc.date, entry);
    }
  } else {
    const activeJobs = (input.jobs ?? []).filter(isActiveJob);
    for (const job of activeJobs) {
      const start = job.startDate ?? todayISO();
      const end = job.dueDate || start;
      const span = workingDaysBetween(start, end, weekStartsOn);
      if (!span.length) continue;
      const remaining = jobRemainingHours(job);
      const perDay = remaining / span.length;
      for (const day of span) {
        const entry = booked.get(day) ?? { hours: 0, jobIds: new Set() };
        entry.hours += perDay;
        entry.jobIds.add(job.id);
        booked.set(day, entry);
      }
    }
  }

  return days.map((date) => {
    const capacityHours = shopCapacityHours(date, hoursPerDay, weekStartsOn, holidays);
    const entry = booked.get(date);
    const bookedHours = clampHours(entry?.hours ?? 0);
    const utilizationBps =
      capacityHours > 0 ? Math.round((bookedHours / capacityHours) * 10_000) : bookedHours > 0 ? 20_000 : 0;
    return {
      date,
      capacityHours,
      bookedHours,
      remainingHours: clampHours(Math.max(0, capacityHours - bookedHours)),
      utilizationBps,
      isOverloaded: utilizationBps > CAPACITY_OVERLOAD_BPS,
      isWarning: utilizationBps > CAPACITY_WARNING_BPS && utilizationBps <= CAPACITY_OVERLOAD_BPS,
      jobIds: entry ? [...entry.jobIds] : [],
    };
  });
}

export function detectOverloads(calendar: DayCapacity[]): OverloadWindow[] {
  const windows: OverloadWindow[] = [];
  let current: DayCapacity[] = [];

  const flush = () => {
    if (!current.length) return;
    windows.push({
      start: current[0].date,
      end: current[current.length - 1].date,
      peakUtilizationBps: Math.max(...current.map((d) => d.utilizationBps)),
      days: current,
    });
    current = [];
  };

  for (const day of calendar) {
    if (day.isOverloaded) current.push(day);
    else flush();
  }
  flush();
  return windows;
}

export function scoreDueDateRisk(
  job: Job,
  opts?: {
    asOfISO?: string;
    hoursPerDay?: number;
    weekStartsOn?: 0 | 1;
    holidays?: string[];
    competingJobs?: Job[];
  }
): DueDateRisk {
  const asOf = opts?.asOfISO ?? todayISO();
  if (!job.dueDate || !isValid(parseISO(job.dueDate))) {
    return {
      jobId: job.id,
      dueDate: job.dueDate ?? "",
      daysRemaining: 0,
      remainingHours: jobRemainingHours(job),
      availableShopHours: 0,
      riskLevel: "unknown",
      score: 50,
      rationale: "Job has no valid due date",
    };
  }

  const daysRemaining = daysUntil(job.dueDate, parseISO(asOf));
  const remainingHours = jobRemainingHours(job);
  const hoursPerDay = opts?.hoursPerDay ?? DEFAULT_SHOP_HOURS_PER_DAY;
  const weekStartsOn = opts?.weekStartsOn ?? 1;
  const workDays = workingDaysBetween(
    asOf,
    daysRemaining >= 0 ? job.dueDate : asOf,
    weekStartsOn
  ).filter((d) => !(opts?.holidays ?? []).includes(d));

  let availableShopHours = clampHours(workDays.length * hoursPerDay);
  if (opts?.competingJobs?.length) {
    const competitors = opts.competingJobs.filter(
      (j) => j.id !== job.id && isActiveJob(j) && (j.priority ?? 5) <= (job.priority ?? 5)
    );
    const competingHours = competitors.reduce((sum, j) => sum + jobRemainingHours(j), 0);
    availableShopHours = clampHours(Math.max(0, availableShopHours - competingHours * 0.35));
  }

  let riskLevel: DueDateRiskLevel;
  let rationale: string;
  let score: number;

  if (daysRemaining < 0) {
    riskLevel = "overdue";
    score = 100;
    rationale = `Overdue by ${Math.abs(daysRemaining)} day(s) with ${remainingHours}h remaining`;
  } else if (remainingHours > availableShopHours) {
    riskLevel = "critical";
    score = 90;
    rationale = `Needs ${remainingHours}h but only ${availableShopHours}h capacity before due`;
  } else if (daysRemaining <= DUE_DATE_RISK.criticalDays || remainingHours > availableShopHours * 0.9) {
    riskLevel = "critical";
    score = 80;
    rationale = `Due in ${daysRemaining} day(s); capacity nearly exhausted`;
  } else if (daysRemaining <= DUE_DATE_RISK.watchDays || remainingHours > availableShopHours * 0.7) {
    riskLevel = "watch";
    score = 55;
    rationale = `Due soon (${daysRemaining}d); monitor capacity`;
  } else if (daysRemaining <= DUE_DATE_RISK.safeDays) {
    riskLevel = "watch";
    score = 35;
    rationale = `Inside ${DUE_DATE_RISK.safeDays}-day window`;
  } else {
    riskLevel = "safe";
    score = Math.max(0, 25 - Math.min(25, daysRemaining));
    rationale = `Comfortable buffer of ${daysRemaining} day(s)`;
  }

  // Priority elevates score slightly.
  score = Math.min(100, score + (6 - (job.priority ?? 3)) * 2);

  return {
    jobId: job.id,
    dueDate: job.dueDate,
    daysRemaining,
    remainingHours,
    availableShopHours,
    riskLevel,
    score,
    rationale,
  };
}

export function rankJobsByDueDateRisk(
  jobs: Job[],
  opts?: Parameters<typeof scoreDueDateRisk>[1]
): DueDateRisk[] {
  return (jobs ?? [])
    .filter(isActiveJob)
    .map((job) => scoreDueDateRisk(job, { ...opts, competingJobs: jobs }))
    .sort((a, b) => b.score - a.score || a.daysRemaining - b.daysRemaining);
}

export function computeCriticalPath(job: Job): CriticalPathResult {
  const stages = sortStages(job.stages ?? []);
  let offset = 0;
  let bottleneckStageId: string | null = null;
  let bottleneckHours = -1;
  const mapped = stages.map((stage) => {
    const remaining = stageRemainingHours(stage);
    const earliestStartOffsetHours = offset;
    const earliestFinishOffsetHours = offset + remaining;
    offset = earliestFinishOffsetHours;
    if (remaining > bottleneckHours && stage.status !== "skipped") {
      bottleneckHours = remaining;
      bottleneckStageId = stage.id;
    }
    return {
      stageId: stage.id,
      name: stage.name,
      sortOrder: stage.sortOrder,
      estimatedHours: clampHours(stage.estimatedHours),
      remainingHours: remaining,
      isOnCriticalPath: stage.status !== "skipped",
      earliestStartOffsetHours,
      earliestFinishOffsetHours,
    };
  });

  return {
    jobId: job.id,
    stages: mapped,
    totalHours: clampHours(
      stages.reduce((sum, s) => sum + clampHours(s.estimatedHours), 0)
    ),
    remainingHours: clampHours(mapped.reduce((sum, s) => sum + s.remainingHours, 0)),
    bottleneckStageId,
  };
}

export function hoursToCalendarDays(
  hours: number,
  hoursPerDay = DEFAULT_SHOP_HOURS_PER_DAY
): number {
  const hpd = Math.max(0.5, hoursPerDay);
  return Math.ceil(clampHours(hours) / hpd);
}

export function suggestStartDate(
  job: Job,
  opts?: {
    asOfISO?: string;
    hoursPerDay?: number;
    weekStartsOn?: 0 | 1;
    holidays?: string[];
    bufferDays?: number;
  }
): string {
  const asOf = opts?.asOfISO ?? todayISO();
  const hoursPerDay = opts?.hoursPerDay ?? DEFAULT_SHOP_HOURS_PER_DAY;
  const bufferDays = opts?.bufferDays ?? 1;
  const remaining = jobRemainingHours(job);
  const neededDays = hoursToCalendarDays(remaining, hoursPerDay) + bufferDays;

  if (!job.dueDate || !isValid(parseISO(job.dueDate))) {
    return asOf;
  }

  let cursor = job.dueDate;
  let counted = 0;
  // Walk backward across working days from due date.
  for (let i = 0; i < 366; i++) {
    const capacity = shopCapacityHours(
      cursor,
      hoursPerDay,
      opts?.weekStartsOn ?? 1,
      opts?.holidays ?? []
    );
    if (capacity > 0) counted += 1;
    if (counted >= neededDays) {
      return cursor < asOf ? asOf : cursor;
    }
    cursor = addDaysISO(cursor, -1);
    if (cursor < asOf) return asOf;
  }
  return asOf;
}

export function scheduleJobStages(
  job: Job,
  opts?: {
    startISO?: string;
    hoursPerDay?: number;
    weekStartsOn?: 0 | 1;
    holidays?: string[];
  }
): ScheduledStage[] {
  const startISO = opts?.startISO ?? job.startDate ?? suggestStartDate(job, opts);
  const hoursPerDay = opts?.hoursPerDay ?? DEFAULT_SHOP_HOURS_PER_DAY;
  const weekStartsOn = opts?.weekStartsOn ?? 1;
  const holidays = opts?.holidays ?? [];
  const stages = sortStages(job.stages ?? []);
  const result: ScheduledStage[] = [];

  let cursor = startISO;
  for (const stage of stages) {
    const hours = stageRemainingHours(stage) || clampHours(stage.estimatedHours);
    const daysNeeded = Math.max(1, hoursToCalendarDays(hours || 0.5, hoursPerDay));
    const plannedStart = cursor;
    let plannedEnd = cursor;
    let counted = 0;
    while (counted < daysNeeded) {
      if (shopCapacityHours(plannedEnd, hoursPerDay, weekStartsOn, holidays) > 0) {
        counted += 1;
        if (counted >= daysNeeded) break;
      }
      plannedEnd = addDaysISO(plannedEnd, 1);
    }
    result.push({
      jobId: job.id,
      jobNumber: job.number,
      jobTitle: job.title,
      stageId: stage.id,
      stageName: stage.name,
      sortOrder: stage.sortOrder,
      status: stage.status,
      estimatedHours: clampHours(stage.estimatedHours),
      actualHours: clampHours(stage.actualHours),
      remainingHours: stageRemainingHours(stage),
      plannedStart,
      plannedEnd,
      location: job.location,
      priority: job.priority,
    });
    cursor = addDaysISO(plannedEnd, 1);
  }
  return result;
}

export function buildSuggestedSchedule(
  job: Job,
  opts?: Parameters<typeof scheduleJobStages>[1] & { dueHard?: boolean }
): SuggestedSchedule {
  const start = opts?.startISO ?? suggestStartDate(job, opts);
  const stages = scheduleJobStages(job, { ...opts, startISO: start });
  const suggestedEnd = stages.length
    ? stages[stages.length - 1].plannedEnd
    : addDaysISO(start, hoursToCalendarDays(jobRemainingHours(job), opts?.hoursPerDay));

  let feasible = true;
  let reason = "Schedule fits before due date";
  if (job.dueDate && suggestedEnd > job.dueDate) {
    feasible = !(opts?.dueHard ?? true);
    reason = `Projected finish ${suggestedEnd} is after due date ${job.dueDate}`;
  }

  return {
    jobId: job.id,
    suggestedStart: start,
    suggestedEnd,
    stages,
    feasible,
    reason,
  };
}

export function buildJobCalendarEvents(
  jobs: Job[],
  opts?: { includeStages?: boolean; includeDelivery?: boolean }
): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  for (const job of jobs ?? []) {
    if (job.status === "cancelled") continue;
    const start = job.startDate ?? suggestStartDate(job);
    const end = job.dueDate || start;
    events.push({
      id: `job-${job.id}`,
      jobId: job.id,
      title: `${job.number} · ${job.title}`,
      start,
      end,
      allDay: true,
      location: job.location,
      status: job.status,
      priority: job.priority,
      kind: "job",
      colorHint:
        job.priority <= 2 ? "danger" : job.status === "on_hold" ? "warning" : "info",
    });

    if (opts?.includeStages) {
      for (const stage of scheduleJobStages(job, { startISO: start })) {
        events.push({
          id: `stage-${stage.stageId}`,
          jobId: job.id,
          title: `${job.number}: ${stage.stageName}`,
          start: stage.plannedStart,
          end: stage.plannedEnd,
          allDay: true,
          location: job.location,
          status: job.status,
          priority: job.priority,
          kind: "stage",
          colorHint: stage.status === "done" ? "success" : "neutral",
        });
      }
    }

    if (opts?.includeDelivery && job.deliveredAt) {
      const day = job.deliveredAt.slice(0, 10);
      events.push({
        id: `delivery-${job.id}`,
        jobId: job.id,
        title: `Deliver ${job.number}`,
        start: day,
        end: day,
        allDay: true,
        location: job.location,
        status: job.status,
        priority: job.priority,
        kind: "delivery",
        colorHint: "success",
      });
    }
  }
  return events.sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
}

export function detectLocationConflicts(
  jobs: Job[],
  opts?: { asOfISO?: string; horizonDays?: number }
): LocationConflict[] {
  const asOf = opts?.asOfISO ?? todayISO();
  const horizon = opts?.horizonDays ?? 30;
  const end = addDaysISO(asOf, horizon);
  const byKey = new Map<string, Job[]>();

  for (const job of (jobs ?? []).filter(isActiveJob)) {
    if (!job.location?.trim()) continue;
    const start = job.startDate && job.startDate > asOf ? job.startDate : asOf;
    const due = job.dueDate && job.dueDate < end ? job.dueDate : end;
    if (start > end) continue;
    for (const day of daysInRange(start, due)) {
      if (day < asOf || day > end) continue;
      const key = `${job.location}::${day}`;
      const list = byKey.get(key) ?? [];
      list.push(job);
      byKey.set(key, list);
    }
  }

  const conflicts: LocationConflict[] = [];
  for (const [key, list] of byKey) {
    const unique = new Map(list.map((j) => [j.id, j]));
    if (unique.size < 2) continue;
    const [location, date] = key.split("::");
    const jobsArr = [...unique.values()];
    conflicts.push({
      location,
      date,
      jobIds: jobsArr.map((j) => j.id),
      jobs: jobsArr.map((j) => ({ id: j.id, number: j.number, title: j.title })),
    });
  }

  return conflicts.sort((a, b) => a.date.localeCompare(b.date) || a.location.localeCompare(b.location));
}

export function detectScheduleOverlaps(
  events: CalendarEvent[]
): Array<{ a: CalendarEvent; b: CalendarEvent; overlapDays: number }> {
  const jobEvents = events.filter((e) => e.kind === "job");
  const overlaps: Array<{ a: CalendarEvent; b: CalendarEvent; overlapDays: number }> = [];
  for (let i = 0; i < jobEvents.length; i++) {
    for (let j = i + 1; j < jobEvents.length; j++) {
      const a = jobEvents[i];
      const b = jobEvents[j];
      if (a.location && b.location && a.location !== b.location) continue;
      const start = a.start > b.start ? a.start : b.start;
      const end = a.end < b.end ? a.end : b.end;
      if (start <= end) {
        overlaps.push({
          a,
          b,
          overlapDays: differenceInCalendarDays(parseISO(end), parseISO(start)) + 1,
        });
      }
    }
  }
  return overlaps.sort((x, y) => y.overlapDays - x.overlapDays);
}

export function applyTimeEntriesToStages(
  stages: JobStage[],
  entries: TimeEntry[]
): JobStage[] {
  const minutesByStage = new Map<string, number>();
  for (const entry of entries ?? []) {
    if (!entry.stageId) continue;
    minutesByStage.set(
      entry.stageId,
      (minutesByStage.get(entry.stageId) ?? 0) + Math.max(0, entry.minutes)
    );
  }
  return sortStages(stages).map((stage) => {
    const minutes = minutesByStage.get(stage.id);
    if (minutes == null) return stage;
    return {
      ...stage,
      actualHours: clampHours(minutes / 60),
    };
  });
}

export function stageProgressBps(stage: JobStage): number {
  const est = clampHours(stage.estimatedHours);
  if (stage.status === "done") return 10_000;
  if (stage.status === "skipped") return 0;
  if (est <= 0) return stage.status === "active" ? 5_000 : 0;
  return Math.min(10_000, Math.round((clampHours(stage.actualHours) / est) * 10_000));
}

export function jobProgressBps(job: Job): number {
  const stages = job.stages ?? [];
  if (!stages.length) return 0;
  const weights = stages.map((s) => Math.max(0.25, clampHours(s.estimatedHours)));
  const total = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  stages.forEach((stage, i) => {
    acc += (stageProgressBps(stage) / 10_000) * weights[i];
  });
  return total > 0 ? Math.round((acc / total) * 10_000) : 0;
}

export function redistributeHoursToDeadline(
  job: Job,
  opts?: { asOfISO?: string; hoursPerDay?: number; weekStartsOn?: 0 | 1 }
): { ok: boolean; hoursPerDayNeeded: number; shopHoursPerDay: number; rationale: string } {
  const asOf = opts?.asOfISO ?? todayISO();
  const shopHours = opts?.hoursPerDay ?? DEFAULT_SHOP_HOURS_PER_DAY;
  if (!job.dueDate) {
    return {
      ok: false,
      hoursPerDayNeeded: 0,
      shopHoursPerDay: shopHours,
      rationale: "No due date set",
    };
  }
  const workDays = workingDaysBetween(asOf, job.dueDate, opts?.weekStartsOn ?? 1);
  if (!workDays.length) {
    return {
      ok: false,
      hoursPerDayNeeded: jobRemainingHours(job),
      shopHoursPerDay: shopHours,
      rationale: "No working days left before due date",
    };
  }
  const needed = jobRemainingHours(job) / workDays.length;
  return {
    ok: needed <= shopHours,
    hoursPerDayNeeded: clampHours(needed),
    shopHoursPerDay: shopHours,
    rationale:
      needed <= shopHours
        ? `Requires ${clampHours(needed)}h/day across ${workDays.length} working days`
        : `Needs ${clampHours(needed)}h/day but shop only has ${shopHours}h/day`,
  };
}

export function freeCapacitySlots(
  calendar: DayCapacity[],
  minHours = 1
): Array<{ date: string; remainingHours: number }> {
  return calendar
    .filter((d) => d.remainingHours >= minHours && !d.isOverloaded)
    .map((d) => ({ date: d.date, remainingHours: d.remainingHours }));
}

export function packJobsIntoCapacity(
  jobs: Job[],
  opts: {
    startISO: string;
    endISO: string;
    hoursPerDay?: number;
    weekStartsOn?: 0 | 1;
    holidays?: string[];
  }
): Array<{ jobId: string; allocations: Array<{ date: string; hours: number }>; unscheduledHours: number }> {
  const calendar = buildCapacityCalendar({
    startISO: opts.startISO,
    endISO: opts.endISO,
    jobs: [],
    hoursPerDay: opts.hoursPerDay,
    weekStartsOn: opts.weekStartsOn,
    holidays: opts.holidays,
  });
  const remainingCapacity = new Map(calendar.map((d) => [d.date, d.capacityHours]));
  const ordered = [...jobs]
    .filter(isActiveJob)
    .sort((a, b) => (a.priority - b.priority) || a.dueDate.localeCompare(b.dueDate));

  return ordered.map((job) => {
    let left = jobRemainingHours(job);
    const allocations: Array<{ date: string; hours: number }> = [];
    for (const day of calendar) {
      if (left <= 0) break;
      if (job.dueDate && day.date > job.dueDate) break;
      const free = remainingCapacity.get(day.date) ?? 0;
      if (free <= 0) continue;
      const use = Math.min(free, left);
      allocations.push({ date: day.date, hours: clampHours(use) });
      remainingCapacity.set(day.date, clampHours(free - use));
      left = clampHours(left - use);
    }
    return {
      jobId: job.id,
      allocations,
      unscheduledHours: left,
    };
  });
}

export function summarizeShopLoad(
  jobs: Job[],
  opts?: { asOfISO?: string; horizonDays?: number; hoursPerDay?: number }
): {
  activeJobs: number;
  remainingHours: number;
  horizonCapacityHours: number;
  utilizationBps: number;
  overdueCount: number;
  atRiskCount: number;
} {
  const asOf = opts?.asOfISO ?? todayISO();
  const horizonDays = opts?.horizonDays ?? 14;
  const hoursPerDay = opts?.hoursPerDay ?? DEFAULT_SHOP_HOURS_PER_DAY;
  const end = addDaysISO(asOf, horizonDays);
  const calendar = buildCapacityCalendar({
    startISO: asOf,
    endISO: end,
    jobs,
    hoursPerDay,
  });
  const active = (jobs ?? []).filter(isActiveJob);
  const risks = rankJobsByDueDateRisk(active, { asOfISO: asOf, hoursPerDay });
  const remainingHours = clampHours(active.reduce((sum, j) => sum + jobRemainingHours(j), 0));
  const horizonCapacityHours = clampHours(
    calendar.reduce((sum, d) => sum + d.capacityHours, 0)
  );
  return {
    activeJobs: active.length,
    remainingHours,
    horizonCapacityHours,
    utilizationBps:
      horizonCapacityHours > 0
        ? Math.round((remainingHours / horizonCapacityHours) * 10_000)
        : 0,
    overdueCount: risks.filter((r) => r.riskLevel === "overdue").length,
    atRiskCount: risks.filter((r) => r.riskLevel === "critical" || r.riskLevel === "watch")
      .length,
  };
}

export function formatStageScheduleSummary(stages: ScheduledStage[]): string {
  if (!stages.length) return "No stages scheduled";
  return stages
    .map(
      (s) =>
        `${s.stageName}: ${s.plannedStart} → ${s.plannedEnd} (${s.remainingHours}h left, ${formatMinutes(Math.round(s.remainingHours * 60))})`
    )
    .join("; ");
}

export function earliestFeasibleDelivery(
  job: Job,
  opts?: Parameters<typeof scheduleJobStages>[1]
): string {
  const schedule = buildSuggestedSchedule(job, opts);
  return schedule.suggestedEnd;
}

export function shiftJobSchedule(
  job: Job,
  dayDelta: number
): Job {
  if (!dayDelta) return job;
  const shift = (iso?: string) => {
    if (!iso) return iso;
    const d = parseISO(iso.slice(0, 10));
    if (!isValid(d)) return iso;
    return format(addDays(startOfDay(d), dayDelta), "yyyy-MM-dd");
  };
  return {
    ...job,
    startDate: shift(job.startDate),
    dueDate: shift(job.dueDate) ?? job.dueDate,
    updatedAt: new Date().toISOString(),
  };
}

export function jobsTouchingDate(jobs: Job[], dateISO: string): Job[] {
  return (jobs ?? []).filter((job) => {
    if (!isActiveJob(job)) return false;
    const start = job.startDate ?? dateISO;
    const end = job.dueDate || start;
    return start <= dateISO && dateISO <= end;
  });
}

/** Jobs due within the next `withinDays` (including overdue open jobs). */
export function dueSoonJobs(jobs: Job[], withinDays = 7): Job[] {
  const today = todayISO();
  const horizon = addDaysISO(today, withinDays);
  return (jobs ?? [])
    .filter((job) => isActiveJob(job) && job.status !== "delivered")
    .filter((job) => Boolean(job.dueDate) && job.dueDate <= horizon)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

/** Count of jobs by status for pipeline reporting. */
export function pipelineCounts(jobs: Job[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const job of jobs ?? []) {
    counts[job.status] = (counts[job.status] ?? 0) + 1;
  }
  return counts;
}

/** Compatibility helpers for job detail UI. */
export function dueDateRisk(
  job: Job,
  hoursPerDay?: number
): DueDateRisk & { label: DueDateRiskLevel } {
  const risk = scoreDueDateRisk(job, { hoursPerDay });
  return { ...risk, label: risk.riskLevel };
}

export function formatRiskLabel(label: DueDateRiskLevel | string): string {
  switch (label) {
    case "safe":
      return "On track";
    case "watch":
      return "Watch closely";
    case "critical":
      return "At risk";
    case "overdue":
      return "Overdue";
    case "unknown":
      return "No due date";
    default:
      return String(label);
  }
}
