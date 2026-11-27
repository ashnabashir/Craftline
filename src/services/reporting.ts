import type {
  AppState,
  Client,
  Expense,
  ExpenseCategory,
  Invoice,
  Job,
  JobStatus,
  Material,
  Payment,
  PurchaseOrder,
  Quote,
  TimeEntry,
} from "@/domain/types";
import {
  computeInvoiceTotals,
  computeQuoteTotals,
  estimateJobProfit,
  laborCostFromEntries,
  sumTimeEntryHours,
} from "@/services/costing";
import {
  invoiceBalance,
  outstandingArTotal,
  recognizeRevenueByMonth,
  buildAgingReport,
  agingBucketsMap,
  arByClient,
  type AgingBucket,
} from "@/services/invoicing";
import { summarizeQuotePipeline, quoteAcceptanceRate } from "@/services/quoting";
import {
  jobRemainingHours,
  summarizeShopLoad,
  pipelineCounts,
  dueSoonJobs,
} from "@/services/scheduling";
import { valueStock, filterLowStock, inventoryHealthScore } from "@/services/inventory";
import {
  addDaysISO,
  monthBounds,
  monthKeysBack,
  todayISO,
} from "@/lib/dates";
import { marginBps, sumCents } from "@/lib/money";
import { format, parseISO, isValid, startOfWeek, addWeeks, eachDayOfInterval } from "date-fns";
import { PIPELINE_ACTIVE_STATUSES, DEFAULT_SHOP_HOURS_PER_DAY } from "@/domain/constants";

export interface DashboardKpis {
  openJobs: number;
  jobsDueSoon: number;
  quotesAwaiting: number;
  overdueInvoices: number;
  arBalanceCents: number;
  cashCollectedMonthCents: number;
  revenueMonthCents: number;
  expensesMonthCents: number;
  inventoryValueCents: number;
  lowStockCount: number;
  shopUtilizationBps: number;
  avgJobMarginBps: number;
}

export interface MonthlyRevenuePoint {
  monthKey: string;
  invoicedCents: number;
  collectedCents: number;
  expenseCents: number;
  netCents: number;
}

export interface PipelineFunnelStage {
  status: JobStatus;
  count: number;
  estimatedHours: number;
  estimatedRevenueCents: number;
}

export interface MaterialUsageRow {
  materialId: string;
  name: string;
  sku: string;
  quantity: number;
  costCents: number;
  jobCount: number;
}

export interface LaborUtilization {
  workerName: string;
  totalHours: number;
  billableHours: number;
  utilizationBps: number;
  billableCents: number;
  entryCount: number;
}

export interface ClientLifetimeValue {
  clientId: string;
  displayName: string;
  invoiceCount: number;
  revenueCents: number;
  paidCents: number;
  jobCount: number;
  avgJobCents: number;
  lastActivityISO: string;
}

export interface ExpenseByCategoryRow {
  category: ExpenseCategory;
  amountCents: number;
  count: number;
  shareBps: number;
}

export interface CashflowProjectionPoint {
  date: string;
  inflowCents: number;
  outflowCents: number;
  netCents: number;
  cumulativeCents: number;
}

export interface TopClientRow {
  clientId: string;
  displayName: string;
  revenueCents: number;
  jobCount: number;
}

export interface JobMarginRow {
  jobId: string;
  number: string;
  title: string;
  status: JobStatus;
  revenueCents: number;
  costCents: number;
  profitCents: number;
  marginBps: number;
}

function materialsMap(materials: Material[]): Map<string, Material> {
  return new Map(materials.map((m) => [m.id, m]));
}

function clientsMap(clients: Client[]): Map<string, Client> {
  return new Map(clients.map((c) => [c.id, c]));
}

function inMonth(iso: string, monthKey: string): boolean {
  return iso.slice(0, 7) === monthKey;
}

export function currentMonthKey(asOf = new Date()): string {
  return format(asOf, "yyyy-MM");
}

export function buildDashboardKpis(
  state: Pick<
    AppState,
    | "jobs"
    | "quotes"
    | "invoices"
    | "payments"
    | "expenses"
    | "materials"
    | "timeEntries"
    | "settings"
  >,
  opts?: { asOfISO?: string }
): DashboardKpis {
  const asOf = opts?.asOfISO ?? todayISO();
  const monthKey = asOf.slice(0, 7);
  const openJobs = state.jobs.filter(
    (j) => !["paid", "cancelled", "delivered"].includes(j.status)
  );
  // Match the dashboard "Due soon" panel: overdue + due within 14 days.
  const jobsDueSoon = dueSoonJobs(state.jobs, 14).length;

  const quotesAwaiting = state.quotes.filter((q) => q.status === "sent").length;
  const aging = buildAgingReport(state.invoices, state.payments, asOf);
  const overdueInvoices = aging
    .filter((b) => b.bucket !== "current")
    .reduce((sum, b) => sum + b.invoiceCount, 0);

  const revenueMonth = recognizeRevenueByMonth(state.invoices, state.payments, {
    months: 1,
    asOf: parseISO(asOf),
    basis: "issued",
  })[0];

  const collected = sumCents(
    state.payments
      .filter((p) => inMonth(p.receivedAt, monthKey))
      .map((p) => p.amountCents)
  );
  const expensesMonthCents = sumCents(
    state.expenses
      .filter((e) => inMonth(e.incurredAt, monthKey))
      .map((e) => e.amountCents)
  );

  const stock = valueStock(state.materials);
  const lowStockCount = filterLowStock(state.materials).length;
  const shop = summarizeShopLoad(state.jobs, {
    asOfISO: asOf,
    hoursPerDay: state.settings.shopHoursPerDay,
  });

  const matMap = materialsMap(state.materials);
  const margins = state.jobs
    .filter((j) => !["cancelled", "inquiry"].includes(j.status))
    .map((j) =>
      estimateJobProfit(j, matMap, {
        timeEntries: state.timeEntries.filter((t) => t.jobId === j.id),
      })
    );
  const avgJobMarginBps =
    margins.length > 0
      ? Math.round(
          margins.reduce((sum, m) => sum + m.marginBps, 0) / margins.length
        )
      : 0;

  return {
    openJobs: openJobs.length,
    jobsDueSoon,
    quotesAwaiting,
    overdueInvoices,
    arBalanceCents: outstandingArTotal(state.invoices, state.payments, asOf),
    cashCollectedMonthCents: collected,
    revenueMonthCents: revenueMonth?.recognizedCents ?? 0,
    expensesMonthCents,
    inventoryValueCents: stock.onHandValueCents,
    lowStockCount,
    shopUtilizationBps: shop.utilizationBps,
    avgJobMarginBps,
  };
}

export function revenueByMonth(
  invoices: Invoice[],
  payments: Payment[],
  expenses: Expense[] = [],
  months = 12,
  asOf = new Date()
): MonthlyRevenuePoint[] {
  const keys = monthKeysBack(months, asOf);
  const recognized = recognizeRevenueByMonth(invoices, payments, {
    months,
    asOf,
    basis: "issued",
  });
  const byKey = new Map(recognized.map((r) => [r.monthKey, r]));

  return keys.map((monthKey) => {
    const row = byKey.get(monthKey);
    const { start, end } = monthBounds(monthKey);
    const collectedCents = sumCents(
      payments
        .filter((p) => {
          const day = p.receivedAt.slice(0, 10);
          return day >= start && day <= end;
        })
        .map((p) => p.amountCents)
    );
    const expenseCents = sumCents(
      expenses
        .filter((e) => {
          const day = e.incurredAt.slice(0, 10);
          return day >= start && day <= end;
        })
        .map((e) => e.amountCents)
    );
    const invoicedCents = row?.recognizedCents ?? 0;
    return {
      monthKey,
      invoicedCents,
      collectedCents,
      expenseCents,
      netCents: collectedCents - expenseCents,
    };
  });
}

export function jobPipelineFunnel(
  jobs: Job[],
  opts?: {
    materials?: Material[];
    includeStatuses?: JobStatus[];
  }
): PipelineFunnelStage[] {
  const statuses: JobStatus[] = opts?.includeStatuses ?? [
    "inquiry",
    "quoted",
    "approved",
    "in_production",
    "finishing",
    "ready",
    "delivered",
    "invoiced",
    "paid",
    "on_hold",
  ];
  const matMap = materialsMap(opts?.materials ?? []);
  return statuses.map((status) => {
    const subset = jobs.filter((j) => j.status === status);
    const estimatedRevenueCents = sumCents(
      subset.map((j) => estimateJobProfit(j, matMap).revenueCents)
    );
    return {
      status,
      count: subset.length,
      estimatedHours: Math.round(
        subset.reduce((sum, j) => sum + jobRemainingHours(j), 0) * 100
      ) / 100,
      estimatedRevenueCents,
    };
  });
}

export function materialUsageReport(
  jobs: Job[],
  materials: Material[],
  opts?: { statusFilter?: JobStatus[] }
): MaterialUsageRow[] {
  const allowed = new Set(
    opts?.statusFilter ?? jobs.map((j) => j.status)
  );
  const matById = materialsMap(materials);
  const map = new Map<
    string,
    { quantity: number; costCents: number; jobIds: Set<string> }
  >();

  for (const job of jobs) {
    if (!allowed.has(job.status)) continue;
    if (job.status === "cancelled") continue;
    for (const line of job.bom ?? []) {
      const wasteQty =
        Math.round(line.quantity * (10_000 + line.wasteFactorBps)) / 10_000;
      const mat = matById.get(line.materialId);
      const unit = line.unitCostSnapshotCents || mat?.unitCostCents || 0;
      const prev = map.get(line.materialId) ?? {
        quantity: 0,
        costCents: 0,
        jobIds: new Set<string>(),
      };
      prev.quantity += wasteQty;
      prev.costCents += Math.round(wasteQty * unit);
      prev.jobIds.add(job.id);
      map.set(line.materialId, prev);
    }
  }

  return [...map.entries()]
    .map(([materialId, v]) => {
      const mat = matById.get(materialId);
      return {
        materialId,
        name: mat?.name ?? materialId,
        sku: mat?.sku ?? "",
        quantity: Math.round(v.quantity * 1000) / 1000,
        costCents: v.costCents,
        jobCount: v.jobIds.size,
      };
    })
    .sort((a, b) => b.costCents - a.costCents);
}

export function laborUtilizationReport(
  timeEntries: TimeEntry[],
  opts?: { fromISO?: string; toISO?: string }
): LaborUtilization[] {
  const map = new Map<string, TimeEntry[]>();
  for (const entry of timeEntries ?? []) {
    const day = entry.startedAt.slice(0, 10);
    if (opts?.fromISO && day < opts.fromISO) continue;
    if (opts?.toISO && day > opts.toISO) continue;
    const list = map.get(entry.workerName) ?? [];
    list.push(entry);
    map.set(entry.workerName, list);
  }

  return [...map.entries()]
    .map(([workerName, entries]) => {
      const totalHours = sumTimeEntryHours(entries);
      const billableHours = sumTimeEntryHours(entries, { billableOnly: true });
      const costs = laborCostFromEntries(entries);
      return {
        workerName,
        totalHours,
        billableHours,
        utilizationBps:
          totalHours > 0 ? Math.round((billableHours / totalHours) * 10_000) : 0,
        billableCents: costs.billableCents,
        entryCount: entries.length,
      };
    })
    .sort((a, b) => b.billableHours - a.billableHours);
}

export function clientLifetimeValues(
  clients: Client[],
  invoices: Invoice[],
  payments: Payment[],
  jobs: Job[]
): ClientLifetimeValue[] {
  const cMap = clientsMap(clients);
  const byClient = new Map<string, ClientLifetimeValue>();

  for (const client of clients) {
    byClient.set(client.id, {
      clientId: client.id,
      displayName: client.displayName,
      invoiceCount: 0,
      revenueCents: 0,
      paidCents: 0,
      jobCount: 0,
      avgJobCents: 0,
      lastActivityISO: client.updatedAt,
    });
  }

  for (const invoice of invoices) {
    if (invoice.status === "void") continue;
    const row = byClient.get(invoice.clientId);
    if (!row) continue;
    row.invoiceCount += 1;
    row.revenueCents += computeInvoiceTotals(invoice).totalCents;
    if (invoice.issuedAt > row.lastActivityISO) row.lastActivityISO = invoice.issuedAt;
  }

  for (const payment of payments) {
    const row = byClient.get(payment.clientId);
    if (!row) continue;
    row.paidCents += payment.amountCents;
    if (payment.receivedAt > row.lastActivityISO) {
      row.lastActivityISO = payment.receivedAt;
    }
  }

  for (const job of jobs) {
    const row = byClient.get(job.clientId);
    if (!row) continue;
    row.jobCount += 1;
    if (job.updatedAt > row.lastActivityISO) row.lastActivityISO = job.updatedAt;
  }

  return [...byClient.values()]
    .map((row) => ({
      ...row,
      displayName: cMap.get(row.clientId)?.displayName ?? row.displayName,
      avgJobCents:
        row.jobCount > 0 ? Math.round(row.revenueCents / row.jobCount) : 0,
    }))
    .sort((a, b) => b.revenueCents - a.revenueCents);
}

export function expensesByCategory(
  expenses: Expense[],
  opts?: { fromISO?: string; toISO?: string }
): ExpenseByCategoryRow[] {
  const map = new Map<ExpenseCategory, { amountCents: number; count: number }>();
  for (const expense of expenses ?? []) {
    const day = expense.incurredAt.slice(0, 10);
    if (opts?.fromISO && day < opts.fromISO) continue;
    if (opts?.toISO && day > opts.toISO) continue;
    const prev = map.get(expense.category) ?? { amountCents: 0, count: 0 };
    prev.amountCents += expense.amountCents;
    prev.count += 1;
    map.set(expense.category, prev);
  }
  const total = sumCents([...map.values()].map((v) => v.amountCents));
  return [...map.entries()]
    .map(([category, v]) => ({
      category,
      amountCents: v.amountCents,
      count: v.count,
      shareBps: total > 0 ? Math.round((v.amountCents / total) * 10_000) : 0,
    }))
    .sort((a, b) => b.amountCents - a.amountCents);
}

export function cashflowProjection(
  input: {
    invoices: Invoice[];
    payments: Payment[];
    expenses: Expense[];
    startingCashCents?: number;
    asOfISO?: string;
    horizonDays?: number;
    scheduledExpenseCentsByDate?: Record<string, number>;
  }
): CashflowProjectionPoint[] {
  const asOf = input.asOfISO ?? todayISO();
  const horizon = input.horizonDays ?? 60;
  const end = addDaysISO(asOf, horizon);
  const points: CashflowProjectionPoint[] = [];
  let cumulative = input.startingCashCents ?? 0;

  // Expected inflows: unpaid invoices by due date (or asOf+7 if overdue)
  const expectedIn: Record<string, number> = {};
  for (const invoice of input.invoices) {
    if (invoice.status === "void" || invoice.status === "draft" || invoice.status === "paid") {
      continue;
    }
    const balance = invoiceBalance(invoice, input.payments, asOf).balanceCents;
    if (balance <= 0) continue;
    let date = invoice.dueAt;
    if (date < asOf) date = addDaysISO(asOf, 7);
    if (date > end) continue;
    expectedIn[date] = (expectedIn[date] ?? 0) + balance;
  }

  const expectedOut: Record<string, number> = {
    ...(input.scheduledExpenseCentsByDate ?? {}),
  };
  // Spread recent monthly expense average as a simple outflow assumption
  const recent = expensesByCategory(input.expenses);
  const monthlyBurn = sumCents(recent.map((r) => r.amountCents));
  if (monthlyBurn > 0) {
    const daily = Math.round(monthlyBurn / 30);
    for (let i = 0; i <= horizon; i++) {
      const date = addDaysISO(asOf, i);
      expectedOut[date] = (expectedOut[date] ?? 0) + daily;
    }
  }

  for (let i = 0; i <= horizon; i++) {
    const date = addDaysISO(asOf, i);
    const inflowCents = expectedIn[date] ?? 0;
    const outflowCents = expectedOut[date] ?? 0;
    const netCents = inflowCents - outflowCents;
    cumulative += netCents;
    points.push({
      date,
      inflowCents,
      outflowCents,
      netCents,
      cumulativeCents: cumulative,
    });
  }
  return points;
}

export function topClients(
  clients: Client[],
  invoices: Invoice[],
  jobs: Job[],
  limit = 10
): TopClientRow[] {
  const ltv = clientLifetimeValues(clients, invoices, [], jobs);
  return ltv.slice(0, limit).map((row) => ({
    clientId: row.clientId,
    displayName: row.displayName,
    revenueCents: row.revenueCents,
    jobCount: row.jobCount,
  }));
}

export function marginByJob(
  jobs: Job[],
  materials: Material[],
  timeEntries: TimeEntry[],
  opts?: {
    invoiceRevenueByJobId?: Record<string, number>;
    statusFilter?: JobStatus[];
  }
): JobMarginRow[] {
  const matMap = materialsMap(materials);
  const allowed = opts?.statusFilter
    ? new Set(opts.statusFilter)
    : null;

  return jobs
    .filter((j) => (allowed ? allowed.has(j.status) : j.status !== "cancelled"))
    .map((job) => {
      const entries = timeEntries.filter((t) => t.jobId === job.id);
      const profit = estimateJobProfit(job, matMap, {
        timeEntries: entries,
        revenueCents: opts?.invoiceRevenueByJobId?.[job.id],
      });
      return {
        jobId: job.id,
        number: job.number,
        title: job.title,
        status: job.status,
        revenueCents: profit.revenueCents,
        costCents: profit.totalCostCents,
        profitCents: profit.grossProfitCents,
        marginBps: profit.marginBps,
      };
    })
    .sort((a, b) => b.marginBps - a.marginBps);
}

export function invoiceRevenueByJob(
  invoices: Invoice[]
): Record<string, number> {
  const map: Record<string, number> = {};
  for (const invoice of invoices ?? []) {
    if (!invoice.jobId || invoice.status === "void") continue;
    map[invoice.jobId] =
      (map[invoice.jobId] ?? 0) + computeInvoiceTotals(invoice).totalCents;
  }
  return map;
}

export function studioPerformanceSnapshot(state: AppState): {
  kpis: DashboardKpis;
  revenueTrend: MonthlyRevenuePoint[];
  pipeline: PipelineFunnelStage[];
  topClients: TopClientRow[];
  quoteStats: ReturnType<typeof quoteAcceptanceRate>;
  quotePipeline: ReturnType<typeof summarizeQuotePipeline>;
  inventoryHealth: ReturnType<typeof inventoryHealthScore>;
  labor: LaborUtilization[];
} {
  return {
    kpis: buildDashboardKpis(state),
    revenueTrend: revenueByMonth(
      state.invoices,
      state.payments,
      state.expenses,
      6
    ),
    pipeline: jobPipelineFunnel(state.jobs, { materials: state.materials }),
    topClients: topClients(state.clients, state.invoices, state.jobs, 5),
    quoteStats: quoteAcceptanceRate(state.quotes),
    quotePipeline: summarizeQuotePipeline(state.quotes),
    inventoryHealth: inventoryHealthScore(state.materials),
    labor: laborUtilizationReport(state.timeEntries),
  };
}

export function jobsCompletedInRange(
  jobs: Job[],
  fromISO: string,
  toISO: string
): Job[] {
  return jobs.filter((job) => {
    if (!job.deliveredAt) return false;
    const day = job.deliveredAt.slice(0, 10);
    return day >= fromISO && day <= toISO;
  });
}

export function throughputMetrics(
  jobs: Job[],
  fromISO: string,
  toISO: string
): {
  completedCount: number;
  avgCycleDays: number | null;
  totalHours: number;
} {
  const completed = jobsCompletedInRange(jobs, fromISO, toISO);
  const cycles: number[] = [];
  for (const job of completed) {
    const start = job.startDate ?? job.createdAt.slice(0, 10);
    const end = job.deliveredAt!.slice(0, 10);
    const s = parseISO(start);
    const e = parseISO(end);
    if (isValid(s) && isValid(e)) {
      cycles.push(
        Math.max(0, Math.round((e.getTime() - s.getTime()) / 86_400_000))
      );
    }
  }
  return {
    completedCount: completed.length,
    avgCycleDays:
      cycles.length > 0
        ? Math.round(cycles.reduce((a, b) => a + b, 0) / cycles.length)
        : null,
    totalHours: Math.round(
      completed.reduce((sum, j) => sum + (j.estimatedHours || 0), 0) * 100
    ) / 100,
  };
}

export function quoteToCashCycle(
  quotes: Quote[],
  invoices: Invoice[],
  payments: Payment[]
): {
  sampleSize: number;
  avgDaysQuoteToInvoice: number | null;
  avgDaysInvoiceToCash: number | null;
  avgDaysQuoteToCash: number | null;
} {
  const qToI: number[] = [];
  const iToC: number[] = [];
  const qToC: number[] = [];

  for (const quote of quotes) {
    if (quote.status !== "accepted" || !quote.acceptedAt) continue;
    const invoice = invoices.find(
      (i) => i.quoteId === quote.id && i.status !== "void"
    );
    if (!invoice) continue;
    const qDay = quote.acceptedAt.slice(0, 10);
    const iDay = invoice.issuedAt.slice(0, 10);
    const qDate = parseISO(qDay);
    const iDate = parseISO(iDay);
    if (isValid(qDate) && isValid(iDate)) {
      qToI.push(Math.max(0, Math.round((iDate.getTime() - qDate.getTime()) / 86_400_000)));
    }
    const pays = payments
      .filter((p) => p.invoiceId === invoice.id)
      .sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));
    if (!pays.length) continue;
    const cashDay = pays[pays.length - 1].receivedAt.slice(0, 10);
    const cDate = parseISO(cashDay);
    if (isValid(iDate) && isValid(cDate)) {
      iToC.push(Math.max(0, Math.round((cDate.getTime() - iDate.getTime()) / 86_400_000)));
    }
    if (isValid(qDate) && isValid(cDate)) {
      qToC.push(Math.max(0, Math.round((cDate.getTime() - qDate.getTime()) / 86_400_000)));
    }
  }

  const avg = (xs: number[]) =>
    xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;

  return {
    sampleSize: qToC.length || qToI.length,
    avgDaysQuoteToInvoice: avg(qToI),
    avgDaysInvoiceToCash: avg(iToC),
    avgDaysQuoteToCash: avg(qToC),
  };
}

export function expenseBurnRate(
  expenses: Expense[],
  months = 3
): { monthlyAvgCents: number; dailyAvgCents: number; monthsSampled: number } {
  const keys = monthKeysBack(months);
  const totals = keys.map((key) => {
    const { start, end } = monthBounds(key);
    return sumCents(
      expenses
        .filter((e) => {
          const day = e.incurredAt.slice(0, 10);
          return day >= start && day <= end;
        })
        .map((e) => e.amountCents)
    );
  });
  const monthlyAvgCents = totals.length
    ? Math.round(totals.reduce((a, b) => a + b, 0) / totals.length)
    : 0;
  return {
    monthlyAvgCents,
    dailyAvgCents: Math.round(monthlyAvgCents / 30),
    monthsSampled: totals.length,
  };
}

export function winLossByMonth(quotes: Quote[], months = 6): Array<{
  monthKey: string;
  accepted: number;
  declined: number;
  expired: number;
  winRateBps: number;
}> {
  const keys = monthKeysBack(months);
  return keys.map((monthKey) => {
    const subset = quotes.filter((q) => q.createdAt.slice(0, 7) === monthKey);
    const accepted = subset.filter((q) => q.status === "accepted").length;
    const declined = subset.filter((q) => q.status === "declined").length;
    const expired = subset.filter((q) => q.status === "expired").length;
    const decided = accepted + declined + expired;
    return {
      monthKey,
      accepted,
      declined,
      expired,
      winRateBps: decided > 0 ? Math.round((accepted / decided) * 10_000) : 0,
    };
  });
}

export function comparePeriods(
  current: MonthlyRevenuePoint[],
  previous: MonthlyRevenuePoint[]
): {
  invoicedDeltaCents: number;
  collectedDeltaCents: number;
  expenseDeltaCents: number;
  netDeltaCents: number;
  invoicedDeltaBps: number;
} {
  const sumField = (
    rows: MonthlyRevenuePoint[],
    field: keyof MonthlyRevenuePoint
  ) =>
    sumCents(
      rows.map((r) => (typeof r[field] === "number" ? (r[field] as number) : 0))
    );
  const invoicedCurrent = sumField(current, "invoicedCents");
  const invoicedPrevious = sumField(previous, "invoicedCents");
  const collectedDeltaCents =
    sumField(current, "collectedCents") - sumField(previous, "collectedCents");
  const expenseDeltaCents =
    sumField(current, "expenseCents") - sumField(previous, "expenseCents");
  const netDeltaCents = sumField(current, "netCents") - sumField(previous, "netCents");
  return {
    invoicedDeltaCents: invoicedCurrent - invoicedPrevious,
    collectedDeltaCents,
    expenseDeltaCents,
    netDeltaCents,
    invoicedDeltaBps:
      invoicedPrevious > 0
        ? Math.round(((invoicedCurrent - invoicedPrevious) / invoicedPrevious) * 10_000)
        : 0,
  };
}

export function shopProfitabilitySummary(
  jobs: Job[],
  materials: Material[],
  timeEntries: TimeEntry[],
  invoices: Invoice[]
): {
  revenueCents: number;
  costCents: number;
  profitCents: number;
  marginBps: number;
  jobCount: number;
} {
  const revenueMap = invoiceRevenueByJob(invoices);
  const rows = marginByJob(jobs, materials, timeEntries, {
    invoiceRevenueByJobId: revenueMap,
    statusFilter: ["delivered", "invoiced", "paid"],
  });
  const revenueCents = sumCents(rows.map((r) => r.revenueCents));
  const costCents = sumCents(rows.map((r) => r.costCents));
  return {
    revenueCents,
    costCents,
    profitCents: revenueCents - costCents,
    marginBps: marginBps(revenueCents, costCents),
    jobCount: rows.length,
  };
}

export function openQuoteValue(quotes: Quote[]): number {
  return sumCents(
    quotes
      .filter((q) => q.status === "sent" || q.status === "draft")
      .map((q) => computeQuoteTotals(q).totalCents)
  );
}

export function backlogValue(
  jobs: Job[],
  materials: Material[]
): { jobCount: number; hours: number; estimatedRevenueCents: number } {
  const open = jobs.filter(
    (j) =>
      !["cancelled", "paid", "delivered", "invoiced"].includes(j.status)
  );
  const matMap = materialsMap(materials);
  return {
    jobCount: open.length,
    hours: Math.round(open.reduce((sum, j) => sum + jobRemainingHours(j), 0) * 100) / 100,
    estimatedRevenueCents: sumCents(
      open.map((j) => estimateJobProfit(j, matMap).revenueCents)
    ),
  };
}

/** Dashboard-facing KPI shape expected by the UI. */
export function dashboardKpis(state: AppState): {
  openJobs: number;
  dueSoon: number;
  arCents: number;
  collectedThisMonth: number;
  lowStock: number;
  stockValueCents: number;
  activeClients: number;
  quotesAwaiting: number;
  overdueInvoices: number;
} {
  const base = buildDashboardKpis(state);
  return {
    openJobs: base.openJobs,
    dueSoon: base.jobsDueSoon,
    arCents: base.arBalanceCents,
    collectedThisMonth: base.cashCollectedMonthCents,
    lowStock: base.lowStockCount,
    stockValueCents: base.inventoryValueCents,
    activeClients: state.clients.filter((c) => c.isActive).length,
    quotesAwaiting: base.quotesAwaiting,
    overdueInvoices: base.overdueInvoices,
  };
}

export function pipelineReport(jobs: Job[]): {
  counts: Record<string, number>;
  avgPriority: number;
  activeCount: number;
  remainingHours: number;
} {
  const counts = pipelineCounts(jobs);
  const active = jobs.filter((j) =>
    (PIPELINE_ACTIVE_STATUSES as readonly string[]).includes(j.status)
  );
  const avgPriority =
    active.length > 0
      ? Math.round(
          (active.reduce((sum, j) => sum + j.priority, 0) / active.length) * 10
        ) / 10
      : 0;
  return {
    counts,
    avgPriority,
    activeCount: active.length,
    remainingHours: Math.round(
      active.reduce((sum, j) => sum + jobRemainingHours(j), 0) * 100
    ) / 100,
  };
}

function laborByMonth(
  timeEntries: TimeEntry[],
  months = 6,
  shopHoursPerDay = DEFAULT_SHOP_HOURS_PER_DAY
): Array<{
  month: string;
  billableHours: number;
  nonBillableHours: number;
  capacityHours: number;
  utilizationBps: number;
}> {
  const keys = monthKeysBack(months);
  return keys.map((monthKey) => {
    const { start, end } = monthBounds(monthKey);
    const entries = timeEntries.filter((e) => {
      const day = e.startedAt.slice(0, 10);
      return day >= start && day <= end;
    });
    const billableHours = sumTimeEntryHours(entries, { billableOnly: true });
    const totalHours = sumTimeEntryHours(entries);
    const nonBillableHours = Math.max(
      0,
      Math.round((totalHours - billableHours) * 100) / 100
    );
    const days = eachDayOfInterval({
      start: parseISO(start),
      end: parseISO(end),
    });
    const workDays = days.filter((d) => {
      const dow = d.getDay();
      return dow !== 0 && dow !== 6;
    }).length;
    const capacityHours = workDays * shopHoursPerDay;
    return {
      month: monthKey,
      billableHours,
      nonBillableHours,
      capacityHours,
      utilizationBps:
        capacityHours > 0
          ? Math.round((billableHours / capacityHours) * 10_000)
          : totalHours > 0
            ? Math.round((billableHours / totalHours) * 10_000)
            : 0,
    };
  });
}

function poOpenValueCents(purchaseOrders: PurchaseOrder[]): number {
  return sumCents(
    purchaseOrders
      .filter((po) => po.status === "ordered" || po.status === "partial")
      .flatMap((po) =>
        po.lines.map((line) => Math.round(line.quantity * line.unitCostCents))
      )
  );
}

function cashflowByWeek(
  invoices: Invoice[],
  payments: Payment[],
  purchaseOrders: PurchaseOrder[],
  weeks = 8
): Array<{
  weekLabel: string;
  netCents: number;
  expectedInCents: number;
  expectedOutCents: number;
}> {
  const asOf = parseISO(todayISO());
  const openPoTotal = poOpenValueCents(purchaseOrders);
  const perWeekOut = Math.round(openPoTotal / Math.max(1, weeks));
  const rows = [];
  for (let i = 0; i < weeks; i++) {
    const weekStart = startOfWeek(addWeeks(asOf, i), { weekStartsOn: 1 });
    const weekEnd = addWeeks(weekStart, 1);
    const start = format(weekStart, "yyyy-MM-dd");
    const endInclusive = format(
      new Date(weekEnd.getTime() - 86_400_000),
      "yyyy-MM-dd"
    );
    const expectedInCents = sumCents(
      invoices
        .filter((inv) => inv.status !== "void" && inv.status !== "draft")
        .filter((inv) => inv.dueAt >= start && inv.dueAt <= endInclusive)
        .map((inv) => invoiceBalance(inv, payments).balanceCents)
    );
    const expectedOutCents = perWeekOut;
    rows.push({
      weekLabel: `${format(weekStart, "MMM d")}–${format(
        new Date(weekEnd.getTime() - 86_400_000),
        "MMM d"
      )}`,
      expectedInCents,
      expectedOutCents,
      netCents: expectedInCents - expectedOutCents,
    });
  }
  return rows;
}

/** Full reports payload consumed by the reports page. */
export function fullReportsBundle(state: AppState): {
  kpis: ReturnType<typeof dashboardKpis>;
  revenue: Array<{ month: string; invoicedCents: number; collectedCents: number }>;
  aging: Record<AgingBucket, number>;
  clients: Array<{
    clientId: string;
    displayName: string;
    jobCount: number;
    collectedCents: number;
    outstandingCents: number;
  }>;
  pipeline: ReturnType<typeof pipelineReport>;
  margins: Array<{
    jobId: string;
    title: string;
    marginBps: number;
    revenueCents: number;
    costCents: number;
  }>;
  materials: Array<{
    materialId: string;
    name: string;
    sku: string;
    quantity: number;
    extendedCents: number;
  }>;
  expenses: Record<string, number>;
  labor: Array<{
    month: string;
    billableHours: number;
    nonBillableHours: number;
    capacityHours: number;
    utilizationBps: number;
  }>;
  cashflow: Array<{
    weekLabel: string;
    netCents: number;
    expectedInCents: number;
    expectedOutCents: number;
  }>;
  dueSoon: Job[];
} {
  const revenue = revenueByMonth(
    state.invoices,
    state.payments,
    state.expenses,
    6
  ).map((row) => ({
    month: row.monthKey,
    invoicedCents: row.invoicedCents,
    collectedCents: row.collectedCents,
  }));

  const ltv = clientLifetimeValues(
    state.clients,
    state.invoices,
    state.payments,
    state.jobs
  );
  const outstanding = new Map(
    arByClient(state.invoices, state.payments).map((row) => [
      row.clientId,
      row.balanceCents,
    ])
  );

  const expenses: Record<string, number> = {};
  for (const row of expensesByCategory(state.expenses)) {
    expenses[row.category] = row.amountCents;
  }

  const usage = materialUsageReport(state.jobs, state.materials);
  const revenueMap = invoiceRevenueByJob(state.invoices);
  const margins = marginByJob(state.jobs, state.materials, state.timeEntries, {
    invoiceRevenueByJobId: revenueMap,
  }).map((m) => ({
    jobId: m.jobId,
    title: m.title,
    marginBps: m.marginBps,
    revenueCents: m.revenueCents,
    costCents: m.costCents,
  }));

  return {
    kpis: dashboardKpis(state),
    revenue,
    aging: agingBucketsMap(state.invoices, state.payments),
    clients: ltv.slice(0, 12).map((c) => ({
      clientId: c.clientId,
      displayName: c.displayName,
      jobCount: c.jobCount,
      collectedCents: c.paidCents,
      outstandingCents: outstanding.get(c.clientId) ?? 0,
    })),
    pipeline: pipelineReport(state.jobs),
    margins,
    materials: usage.map((m) => ({
      materialId: m.materialId,
      name: m.name,
      sku: m.sku,
      quantity: m.quantity,
      extendedCents: m.costCents,
    })),
    expenses,
    labor: laborByMonth(
      state.timeEntries,
      6,
      state.settings.shopHoursPerDay || DEFAULT_SHOP_HOURS_PER_DAY
    ),
    cashflow: cashflowByWeek(
      state.invoices,
      state.payments,
      state.purchaseOrders,
      8
    ),
    dueSoon: dueSoonJobs(state.jobs, 14),
  };
}
