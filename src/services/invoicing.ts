import type {
  Invoice,
  InvoiceLine,
  Job,
  Payment,
  Quote,
  StudioSettings,
} from "@/domain/types";
import {
  AGING_BUCKET_DAYS,
  DOCUMENT_PREFIXES,
  DEFAULT_INVOICE_DUE_DAYS,
} from "@/domain/constants";
import {
  computeInvoiceTotals,
  computeQuoteTotals,
  invoiceLineExtendedCents,
} from "@/services/costing";
import {
  addDaysISO,
  daysUntil,
  isOverdue,
  monthBounds,
  monthKeysBack,
  nowISO,
  todayISO,
} from "@/lib/dates";
import { newId, nextSequential } from "@/lib/ids";
import { sumCents } from "@/lib/money";
import {
  canTransitionInvoice,
  syncInvoiceStatusFromBalance,
  transitionInvoice,
} from "@/services/status-machines";
import { parseISO, format, isValid, startOfMonth } from "date-fns";

export type AgingBucket = "current" | "1_30" | "31_60" | "61_90" | "90_plus";

export interface AgingBucketTotal {
  bucket: AgingBucket;
  invoiceCount: number;
  balanceCents: number;
  invoiceIds: string[];
}

export interface PaymentApplication {
  paymentId: string;
  invoiceId: string;
  appliedCents: number;
  remainingPaymentCents: number;
  invoiceBalanceAfter: number;
}

export interface ApplyPaymentsResult {
  applications: PaymentApplication[];
  invoices: Invoice[];
  unappliedCents: number;
}

export interface InvoiceBalance {
  invoiceId: string;
  totalCents: number;
  paidCents: number;
  balanceCents: number;
  status: Invoice["status"];
  isOverdue: boolean;
  daysPastDue: number;
}

export interface RevenueRecognitionMonth {
  monthKey: string;
  recognizedCents: number;
  invoiceCount: number;
  paymentCents: number;
}

export interface OutstandingArRow {
  invoice: Invoice;
  balance: InvoiceBalance;
  clientId: string;
  agingBucket: AgingBucket;
}

function clampCents(n: number): number {
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n);
}

export function createInvoiceLine(
  partial: Omit<InvoiceLine, "id"> & { id?: string }
): InvoiceLine {
  return {
    id: partial.id ?? newId(),
    description: partial.description.trim() || "Line item",
    quantity: Math.max(0, partial.quantity),
    unitPriceCents: Math.round(partial.unitPriceCents || 0),
    kind: partial.kind,
  };
}

export function buildInvoiceFromQuote(
  quote: Quote,
  settings: Pick<StudioSettings, "invoiceDueDays" | "taxRateBps">,
  opts?: {
    existingNumbers?: string[];
    issuedAt?: string;
    dueAt?: string;
    title?: string;
    includeDepositOnly?: boolean;
    depositBps?: number;
    notes?: string;
  }
): Invoice {
  const totals = computeQuoteTotals(quote);
  const issuedAt = opts?.issuedAt ?? todayISO();
  const dueAt =
    opts?.dueAt ??
    addDaysISO(issuedAt, settings.invoiceDueDays ?? DEFAULT_INVOICE_DUE_DAYS);
  const now = nowISO();

  let lines: InvoiceLine[];
  if (opts?.includeDepositOnly) {
    const depositBps = Math.max(0, Math.min(opts.depositBps ?? 5000, 10_000));
    const depositCents = Math.round((totals.totalCents * depositBps) / 10_000);
    lines = [
      createInvoiceLine({
        kind: "deposit",
        description: `Deposit for quote ${quote.number}`,
        quantity: 1,
        unitPriceCents: depositCents,
      }),
    ];
  } else {
    lines = quote.lines.map((line) =>
      createInvoiceLine({
        kind: line.kind === "other" ? "other" : line.kind,
        description: line.description,
        quantity: line.quantity,
        unitPriceCents: line.unitPriceCents,
      })
    );
    if (quote.discountBps > 0) {
      const discountCents = Math.round(
        (sumCents(lines.map(invoiceLineExtendedCents)) * quote.discountBps) / 10_000
      );
      if (discountCents > 0) {
        lines.push(
          createInvoiceLine({
            kind: "other",
            description: `Discount (${(quote.discountBps / 100).toFixed(2)}%)`,
            quantity: 1,
            unitPriceCents: -discountCents,
          })
        );
      }
    }
  }

  return {
    id: newId(),
    number: nextSequential(opts?.existingNumbers ?? [], DOCUMENT_PREFIXES.invoice),
    clientId: quote.clientId,
    jobId: quote.jobId,
    quoteId: quote.id,
    status: "draft",
    title: opts?.title ?? quote.title,
    lines,
    taxRateBps: opts?.includeDepositOnly
      ? 0
      : quote.taxRateBps || settings.taxRateBps,
    issuedAt,
    dueAt,
    notes: opts?.notes ?? quote.notes ?? "",
    createdAt: now,
    updatedAt: now,
  };
}

export function buildInvoiceFromJob(
  job: Job,
  settings: Pick<
    StudioSettings,
    "invoiceDueDays" | "taxRateBps" | "defaultLaborRateCents"
  >,
  opts?: {
    existingNumbers?: string[];
    laborHours?: number;
    laborRateCents?: number;
    materialCents?: number;
    otherLines?: InvoiceLine[];
    issuedAt?: string;
    dueAt?: string;
  }
): Invoice {
  const issuedAt = opts?.issuedAt ?? todayISO();
  const dueAt =
    opts?.dueAt ??
    addDaysISO(issuedAt, settings.invoiceDueDays ?? DEFAULT_INVOICE_DUE_DAYS);
  const hours = opts?.laborHours ?? job.estimatedHours;
  const rate = opts?.laborRateCents ?? job.laborRateCents ?? settings.defaultLaborRateCents;
  const lines: InvoiceLine[] = [
    createInvoiceLine({
      kind: "labor",
      description: `Labor — ${job.title}`,
      quantity: hours,
      unitPriceCents: rate,
    }),
  ];
  if ((opts?.materialCents ?? 0) > 0) {
    lines.push(
      createInvoiceLine({
        kind: "material",
        description: `Materials — ${job.title}`,
        quantity: 1,
        unitPriceCents: opts!.materialCents!,
      })
    );
  }
  if (opts?.otherLines?.length) lines.push(...opts.otherLines);

  const now = nowISO();
  return {
    id: newId(),
    number: nextSequential(opts?.existingNumbers ?? [], DOCUMENT_PREFIXES.invoice),
    clientId: job.clientId,
    jobId: job.id,
    quoteId: job.quoteId,
    status: "draft",
    title: job.title,
    lines,
    taxRateBps: settings.taxRateBps,
    issuedAt,
    dueAt,
    notes: "",
    createdAt: now,
    updatedAt: now,
  };
}

export function buildDepositInvoice(
  quote: Quote,
  settings: Pick<StudioSettings, "invoiceDueDays">,
  depositBps: number,
  opts?: { existingNumbers?: string[]; dueDays?: number }
): Invoice {
  return buildInvoiceFromQuote(quote, { ...settings, taxRateBps: 0 }, {
    existingNumbers: opts?.existingNumbers,
    includeDepositOnly: true,
    depositBps,
    dueAt: addDaysISO(
      todayISO(),
      opts?.dueDays ?? Math.min(settings.invoiceDueDays, 7)
    ),
    title: `Deposit — ${quote.title}`,
  });
}

export function paymentsForInvoice(
  payments: Payment[],
  invoiceId: string
): Payment[] {
  return (payments ?? [])
    .filter((p) => p.invoiceId === invoiceId)
    .sort((a, b) => a.receivedAt.localeCompare(b.receivedAt) || a.createdAt.localeCompare(b.createdAt));
}

export function paidCentsForInvoice(payments: Payment[], invoiceId: string): number {
  return sumCents(
    paymentsForInvoice(payments, invoiceId).map((p) => clampCents(p.amountCents))
  );
}

export function invoiceBalance(
  invoice: Invoice,
  payments: Payment[],
  asOfISO = todayISO()
): InvoiceBalance {
  const totals = computeInvoiceTotals(invoice);
  const paidCents = paidCentsForInvoice(payments, invoice.id);
  const balanceCents = Math.max(0, totals.totalCents - paidCents);
  const overdue =
    invoice.status !== "void" &&
    invoice.status !== "paid" &&
    invoice.status !== "draft" &&
    balanceCents > 0 &&
    isOverdue(invoice.dueAt, new Date(`${asOfISO}T12:00:00`));
  const daysPastDue = overdue
    ? Math.max(0, -daysUntil(invoice.dueAt, new Date(`${asOfISO}T12:00:00`)))
    : 0;

  return {
    invoiceId: invoice.id,
    totalCents: totals.totalCents,
    paidCents,
    balanceCents,
    status: syncInvoiceStatusFromBalance({
      status: invoice.status,
      totalCents: totals.totalCents,
      paidCents,
      dueAt: invoice.dueAt,
      asOfISO,
    }),
    isOverdue: overdue,
    daysPastDue,
  };
}

export function agingBucketForInvoice(
  invoice: Invoice,
  balanceCents: number,
  asOfISO = todayISO()
): AgingBucket {
  if (balanceCents <= 0) return "current";
  if (invoice.status === "void" || invoice.status === "draft") return "current";
  const daysPast = -daysUntil(invoice.dueAt, new Date(`${asOfISO}T12:00:00`));
  if (daysPast <= AGING_BUCKET_DAYS.current) return "current";
  if (daysPast <= AGING_BUCKET_DAYS.bucket_1_30) return "1_30";
  if (daysPast <= AGING_BUCKET_DAYS.bucket_31_60) return "31_60";
  if (daysPast <= AGING_BUCKET_DAYS.bucket_61_90) return "61_90";
  return "90_plus";
}

export function buildAgingReport(
  invoices: Invoice[],
  payments: Payment[],
  asOfISO = todayISO()
): AgingBucketTotal[] {
  const buckets: Record<AgingBucket, AgingBucketTotal> = {
    current: { bucket: "current", invoiceCount: 0, balanceCents: 0, invoiceIds: [] },
    "1_30": { bucket: "1_30", invoiceCount: 0, balanceCents: 0, invoiceIds: [] },
    "31_60": { bucket: "31_60", invoiceCount: 0, balanceCents: 0, invoiceIds: [] },
    "61_90": { bucket: "61_90", invoiceCount: 0, balanceCents: 0, invoiceIds: [] },
    "90_plus": { bucket: "90_plus", invoiceCount: 0, balanceCents: 0, invoiceIds: [] },
  };

  for (const invoice of invoices ?? []) {
    if (invoice.status === "void") continue;
    const balance = invoiceBalance(invoice, payments, asOfISO);
    if (balance.balanceCents <= 0) continue;
    const bucket = agingBucketForInvoice(invoice, balance.balanceCents, asOfISO);
    buckets[bucket].invoiceCount += 1;
    buckets[bucket].balanceCents += balance.balanceCents;
    buckets[bucket].invoiceIds.push(invoice.id);
  }

  return [
    buckets.current,
    buckets["1_30"],
    buckets["31_60"],
    buckets["61_90"],
    buckets["90_plus"],
  ];
}

export function applyPaymentFifo(
  payment: Payment,
  invoices: Invoice[],
  existingPayments: Payment[],
  opts?: { invoiceIds?: string[] }
): ApplyPaymentsResult {
  let remaining = clampCents(payment.amountCents);
  const applications: PaymentApplication[] = [];
  const open = (invoices ?? [])
    .filter((inv) => inv.clientId === payment.clientId)
    .filter((inv) => inv.status !== "void" && inv.status !== "draft")
    .filter((inv) => !opts?.invoiceIds || opts.invoiceIds.includes(inv.id))
    .map((inv) => ({
      invoice: inv,
      balance: invoiceBalance(inv, existingPayments),
    }))
    .filter((row) => row.balance.balanceCents > 0)
    .sort(
      (a, b) =>
        a.invoice.dueAt.localeCompare(b.invoice.dueAt) ||
        a.invoice.issuedAt.localeCompare(b.invoice.issuedAt)
    );

  const updatedInvoices: Invoice[] = [];

  for (const row of open) {
    if (remaining <= 0) break;
    const applied = Math.min(remaining, row.balance.balanceCents);
    remaining -= applied;
    applications.push({
      paymentId: payment.id,
      invoiceId: row.invoice.id,
      appliedCents: applied,
      remainingPaymentCents: remaining,
      invoiceBalanceAfter: row.balance.balanceCents - applied,
    });

    const paidCents = row.balance.paidCents + applied;
    const nextStatus = syncInvoiceStatusFromBalance({
      status: row.invoice.status,
      totalCents: row.balance.totalCents,
      paidCents,
      dueAt: row.invoice.dueAt,
    });
    const transitioned = transitionInvoice(row.invoice, nextStatus, {
      force: !canTransitionInvoice(row.invoice.status, nextStatus).ok,
      at: payment.receivedAt,
    });
    updatedInvoices.push(transitioned.entity);
  }

  return {
    applications,
    invoices: updatedInvoices,
    unappliedCents: remaining,
  };
}

export function applyPartialPaymentToInvoice(
  invoice: Invoice,
  payment: Payment,
  existingPayments: Payment[]
): {
  ok: boolean;
  reason: string;
  invoice: Invoice;
  appliedCents: number;
  balance: InvoiceBalance;
} {
  if (payment.invoiceId !== invoice.id) {
    return {
      ok: false,
      reason: "Payment invoiceId does not match invoice",
      invoice,
      appliedCents: 0,
      balance: invoiceBalance(invoice, existingPayments),
    };
  }
  if (invoice.status === "void") {
    return {
      ok: false,
      reason: "Cannot pay a void invoice",
      invoice,
      appliedCents: 0,
      balance: invoiceBalance(invoice, existingPayments),
    };
  }
  if (invoice.status === "draft") {
    return {
      ok: false,
      reason: "Send the invoice before applying payment",
      invoice,
      appliedCents: 0,
      balance: invoiceBalance(invoice, existingPayments),
    };
  }

  const withPayment = [...existingPayments, payment];
  const balance = invoiceBalance(invoice, withPayment);
  const appliedCents = clampCents(payment.amountCents);
  const nextStatus = balance.status;
  const transitioned = transitionInvoice(invoice, nextStatus, {
    force: !canTransitionInvoice(invoice.status, nextStatus).ok,
    at: payment.receivedAt,
  });

  return {
    ok: true,
    reason: `Applied ${appliedCents} cents to ${invoice.number}`,
    invoice: transitioned.entity,
    appliedCents,
    balance,
  };
}

export function detectOverdueInvoices(
  invoices: Invoice[],
  payments: Payment[],
  asOfISO = todayISO()
): Invoice[] {
  return (invoices ?? []).filter((invoice) => {
    const balance = invoiceBalance(invoice, payments, asOfISO);
    return balance.isOverdue && balance.balanceCents > 0;
  });
}

export function markOverdueInvoices(
  invoices: Invoice[],
  payments: Payment[],
  asOfISO = todayISO()
): Invoice[] {
  return (invoices ?? []).map((invoice) => {
    const balance = invoiceBalance(invoice, payments, asOfISO);
    if (!balance.isOverdue) return invoice;
    if (invoice.status === "overdue") return invoice;
    const result = transitionInvoice(invoice, "overdue", {
      force: !canTransitionInvoice(invoice.status, "overdue").ok,
      at: `${asOfISO}T12:00:00.000Z`,
    });
    return result.entity;
  });
}

export function recognizeRevenueByMonth(
  invoices: Invoice[],
  payments: Payment[],
  opts?: { months?: number; asOf?: Date; basis?: "issued" | "paid" }
): RevenueRecognitionMonth[] {
  const months = opts?.months ?? 12;
  const asOf = opts?.asOf ?? new Date();
  const keys = monthKeysBack(months, asOf);
  const basis = opts?.basis ?? "issued";
  const map = new Map<string, RevenueRecognitionMonth>(
    keys.map((monthKey) => [
      monthKey,
      { monthKey, recognizedCents: 0, invoiceCount: 0, paymentCents: 0 },
    ])
  );

  if (basis === "issued") {
    for (const invoice of invoices ?? []) {
      if (invoice.status === "void") continue;
      const key = invoice.issuedAt.slice(0, 7);
      const row = map.get(key);
      if (!row) continue;
      row.recognizedCents += computeInvoiceTotals(invoice).totalCents;
      row.invoiceCount += 1;
    }
  }

  for (const payment of payments ?? []) {
    const key = payment.receivedAt.slice(0, 7);
    const row = map.get(key);
    if (!row) continue;
    row.paymentCents += clampCents(payment.amountCents);
    if (basis === "paid") {
      row.recognizedCents += clampCents(payment.amountCents);
    }
  }

  if (basis === "paid") {
    // invoiceCount: distinct invoices paid in month
    for (const key of keys) {
      const { start, end } = monthBounds(key);
      const ids = new Set(
        (payments ?? [])
          .filter((p) => p.receivedAt.slice(0, 10) >= start && p.receivedAt.slice(0, 10) <= end)
          .map((p) => p.invoiceId)
      );
      const row = map.get(key);
      if (row) row.invoiceCount = ids.size;
    }
  }

  return keys.map((k) => map.get(k)!);
}

export function outstandingAr(
  invoices: Invoice[],
  payments: Payment[],
  asOfISO = todayISO()
): OutstandingArRow[] {
  const rows: OutstandingArRow[] = [];
  for (const invoice of invoices ?? []) {
    if (invoice.status === "void" || invoice.status === "draft") continue;
    const balance = invoiceBalance(invoice, payments, asOfISO);
    if (balance.balanceCents <= 0) continue;
    rows.push({
      invoice,
      balance,
      clientId: invoice.clientId,
      agingBucket: agingBucketForInvoice(invoice, balance.balanceCents, asOfISO),
    });
  }
  return rows.sort(
    (a, b) =>
      b.balance.daysPastDue - a.balance.daysPastDue ||
      b.balance.balanceCents - a.balance.balanceCents
  );
}

export function outstandingArTotal(
  invoices: Invoice[],
  payments: Payment[],
  asOfISO = todayISO()
): number {
  return sumCents(
    outstandingAr(invoices, payments, asOfISO).map((r) => r.balance.balanceCents)
  );
}

export function arByClient(
  invoices: Invoice[],
  payments: Payment[],
  asOfISO = todayISO()
): Array<{ clientId: string; balanceCents: number; invoiceCount: number }> {
  const map = new Map<string, { balanceCents: number; invoiceCount: number }>();
  for (const row of outstandingAr(invoices, payments, asOfISO)) {
    const prev = map.get(row.clientId) ?? { balanceCents: 0, invoiceCount: 0 };
    prev.balanceCents += row.balance.balanceCents;
    prev.invoiceCount += 1;
    map.set(row.clientId, prev);
  }
  return [...map.entries()]
    .map(([clientId, v]) => ({ clientId, ...v }))
    .sort((a, b) => b.balanceCents - a.balanceCents);
}

export function sendInvoice(
  invoice: Invoice,
  at = nowISO()
): { ok: boolean; invoice: Invoice; reason: string } {
  if (!invoice.lines.length) {
    return { ok: false, invoice, reason: "Cannot send an empty invoice" };
  }
  const totals = computeInvoiceTotals(invoice);
  if (totals.totalCents < 0) {
    return { ok: false, invoice, reason: "Invoice total cannot be negative" };
  }
  const result = transitionInvoice(invoice, "sent", { at });
  return { ok: result.ok, invoice: result.entity, reason: result.reason };
}

export function voidInvoice(
  invoice: Invoice,
  payments: Payment[],
  at = nowISO()
): { ok: boolean; invoice: Invoice; reason: string } {
  const paid = paidCentsForInvoice(payments, invoice.id);
  if (paid > 0) {
    return {
      ok: false,
      invoice,
      reason: "Cannot void an invoice with payments applied; issue a credit instead",
    };
  }
  const result = transitionInvoice(invoice, "void", { at });
  return { ok: result.ok, invoice: result.entity, reason: result.reason };
}

export function createPayment(input: {
  invoiceId: string;
  clientId: string;
  amountCents: number;
  method: Payment["method"];
  receivedAt?: string;
  reference?: string;
  notes?: string;
}): Payment {
  const now = nowISO();
  return {
    id: newId(),
    invoiceId: input.invoiceId,
    clientId: input.clientId,
    amountCents: clampCents(input.amountCents),
    method: input.method,
    receivedAt: input.receivedAt ?? todayISO(),
    reference: input.reference ?? "",
    notes: input.notes ?? "",
    createdAt: now,
  };
}

export function remainingBalanceAfterPayments(
  invoice: Invoice,
  payments: Payment[]
): number {
  return invoiceBalance(invoice, payments).balanceCents;
}

export function suggestPaymentAllocation(
  clientId: string,
  amountCents: number,
  invoices: Invoice[],
  payments: Payment[]
): Array<{ invoiceId: string; number: string; applyCents: number; balanceCents: number }> {
  let remaining = clampCents(amountCents);
  const rows = outstandingAr(
    invoices.filter((i) => i.clientId === clientId),
    payments
  );
  const allocations = [];
  for (const row of rows) {
    if (remaining <= 0) break;
    const apply = Math.min(remaining, row.balance.balanceCents);
    allocations.push({
      invoiceId: row.invoice.id,
      number: row.invoice.number,
      applyCents: apply,
      balanceCents: row.balance.balanceCents,
    });
    remaining -= apply;
  }
  return allocations;
}

export function invoiceCashCollectedInMonth(
  payments: Payment[],
  monthKey: string
): number {
  const { start, end } = monthBounds(monthKey);
  return sumCents(
    (payments ?? [])
      .filter((p) => {
        const day = p.receivedAt.slice(0, 10);
        return day >= start && day <= end;
      })
      .map((p) => p.amountCents)
  );
}

export function projectCollections(
  invoices: Invoice[],
  payments: Payment[],
  opts?: { asOfISO?: string; assumeDays?: number }
): Array<{ date: string; expectedCents: number; invoiceIds: string[] }> {
  const asOf = opts?.asOfISO ?? todayISO();
  const assumeDays = opts?.assumeDays ?? 7;
  const map = new Map<string, { expectedCents: number; invoiceIds: string[] }>();

  for (const row of outstandingAr(invoices, payments, asOf)) {
    let date = row.invoice.dueAt;
    if (date < asOf) date = addDaysISO(asOf, assumeDays);
    const prev = map.get(date) ?? { expectedCents: 0, invoiceIds: [] };
    prev.expectedCents += row.balance.balanceCents;
    prev.invoiceIds.push(row.invoice.id);
    map.set(date, prev);
  }

  return [...map.entries()]
    .map(([date, v]) => ({ date, ...v }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function depositBalanceForJob(
  invoices: Invoice[],
  payments: Payment[],
  jobId: string
): { depositInvoicedCents: number; depositPaidCents: number; remainingCents: number } {
  const depositInvoices = (invoices ?? []).filter(
    (inv) =>
      inv.jobId === jobId &&
      inv.status !== "void" &&
      inv.lines.some((l) => l.kind === "deposit")
  );
  let depositInvoicedCents = 0;
  let depositPaidCents = 0;
  for (const inv of depositInvoices) {
    const depositLines = inv.lines.filter((l) => l.kind === "deposit");
    const lineTotal = sumCents(depositLines.map(invoiceLineExtendedCents));
    depositInvoicedCents += lineTotal;
    const paid = paidCentsForInvoice(payments, inv.id);
    const totals = computeInvoiceTotals(inv);
    const share =
      totals.totalCents > 0
        ? Math.round((paid * lineTotal) / totals.totalCents)
        : 0;
    depositPaidCents += Math.min(share, lineTotal);
  }
  return {
    depositInvoicedCents,
    depositPaidCents,
    remainingCents: Math.max(0, depositInvoicedCents - depositPaidCents),
  };
}

export function creditMemoLines(
  invoice: Invoice,
  reason: string
): InvoiceLine[] {
  return invoice.lines.map((line) =>
    createInvoiceLine({
      kind: line.kind,
      description: `Credit: ${line.description} (${reason})`,
      quantity: line.quantity,
      unitPriceCents: -Math.abs(line.unitPriceCents),
    })
  );
}

export function invoicesForClient(invoices: Invoice[], clientId: string): Invoice[] {
  return (invoices ?? [])
    .filter((i) => i.clientId === clientId)
    .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
}

export function latestInvoiceForJob(
  invoices: Invoice[],
  jobId: string
): Invoice | undefined {
  return (invoices ?? [])
    .filter((i) => i.jobId === jobId && i.status !== "void")
    .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt))[0];
}

export function averageDaysToPay(
  invoices: Invoice[],
  payments: Payment[]
): number | null {
  const durations: number[] = [];
  for (const invoice of invoices ?? []) {
    if (invoice.status !== "paid") continue;
    const pays = paymentsForInvoice(payments, invoice.id);
    if (!pays.length) continue;
    const last = pays[pays.length - 1].receivedAt.slice(0, 10);
    const issued = invoice.issuedAt.slice(0, 10);
    const start = parseISO(issued);
    const end = parseISO(last);
    if (!isValid(start) || !isValid(end)) continue;
    durations.push(Math.max(0, daysUntil(last, start)));
  }
  if (!durations.length) return null;
  return Math.round(
    durations.reduce((a, b) => a + b, 0) / durations.length
  );
}

export function monthRevenueRunRate(
  invoices: Invoice[],
  payments: Payment[],
  months = 3
): number {
  const series = recognizeRevenueByMonth(invoices, payments, {
    months,
    basis: "paid",
  });
  if (!series.length) return 0;
  return Math.round(
    series.reduce((sum, row) => sum + row.paymentCents, 0) / series.length
  );
}

export function splitInvoiceAcrossMonths(
  invoice: Invoice,
  startMonthKey: string,
  monthCount: number
): Array<{ monthKey: string; amountCents: number }> {
  const total = computeInvoiceTotals(invoice).totalCents;
  const count = Math.max(1, Math.round(monthCount));
  const base = Math.floor(total / count);
  const rows: Array<{ monthKey: string; amountCents: number }> = [];
  let cursor = parseISO(`${startMonthKey}-01`);
  let allocated = 0;
  for (let i = 0; i < count; i++) {
    const monthKey = format(startOfMonth(cursor), "yyyy-MM");
    const amount = i === count - 1 ? total - allocated : base;
    rows.push({ monthKey, amountCents: amount });
    allocated += amount;
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
  }
  return rows;
}

export function isInvoiceCollectible(invoice: Invoice): boolean {
  return (
    invoice.status === "sent" ||
    invoice.status === "partial" ||
    invoice.status === "overdue"
  );
}

export function addInvoiceLine(
  invoice: Invoice,
  line: Omit<InvoiceLine, "id"> | InvoiceLine
): Invoice {
  return {
    ...invoice,
    lines: [...invoice.lines, createInvoiceLine(line)],
    updatedAt: nowISO(),
  };
}

export function removeInvoiceLine(invoice: Invoice, lineId: string): Invoice {
  return {
    ...invoice,
    lines: invoice.lines.filter((l) => l.id !== lineId),
    updatedAt: nowISO(),
  };
}

/** Compatibility aliases for reporting / invoice UI. */
export function createInvoiceFromQuote(
  quote: Quote,
  settings: Pick<StudioSettings, "invoiceDueDays" | "taxRateBps">,
  existingNumbers: string[] = []
): Invoice {
  return buildInvoiceFromQuote(quote, settings, { existingNumbers });
}

export function applyPayment(
  invoice: Invoice,
  existingPayments: Payment[],
  input: {
    invoiceId: string;
    clientId: string;
    amountCents: number;
    method: Payment["method"];
    receivedAt?: string;
    reference?: string;
    notes?: string;
  }
): { payment: Payment; invoice: Invoice } {
  const payment = createPayment(input);
  const result = applyPartialPaymentToInvoice(invoice, payment, existingPayments);
  return { payment, invoice: result.invoice };
}

export function amountPaidCents(payments: Payment[], invoiceId: string): number {
  return paidCentsForInvoice(payments, invoiceId);
}

export function amountDueCents(invoice: Invoice, payments: Payment[]): number {
  return invoiceBalance(invoice, payments).balanceCents;
}

export function deriveInvoiceStatus(
  invoice: Invoice,
  payments: Payment[],
  asOfISO = todayISO()
): Invoice["status"] {
  return invoiceBalance(invoice, payments, asOfISO).status;
}

export function accountsReceivable(
  invoices: Invoice[],
  payments: Payment[],
  asOfISO = todayISO()
): Array<{ invoice: Invoice; dueCents: number; paidCents: number; totalCents: number }> {
  return outstandingAr(invoices, payments, asOfISO).map((row) => ({
    invoice: row.invoice,
    dueCents: row.balance.balanceCents,
    paidCents: row.balance.paidCents,
    totalCents: row.balance.totalCents,
  }));
}

export function agingSummary(
  invoices: Invoice[],
  payments: Payment[],
  asOfISO = todayISO()
): AgingBucketTotal[] {
  return buildAgingReport(invoices, payments, asOfISO);
}

export function revenueByMonth(
  invoices: Invoice[],
  payments: Payment[],
  months = 6
): RevenueRecognitionMonth[] {
  return recognizeRevenueByMonth(invoices, payments, { months, basis: "paid" });
}

export function invoiceAgingLabel(bucket: AgingBucket): string {
  switch (bucket) {
    case "current":
      return "Current";
    case "1_30":
      return "1–30 days";
    case "31_60":
      return "31–60 days";
    case "61_90":
      return "61–90 days";
    case "90_plus":
      return "90+ days";
    default:
      return bucket;
  }
}

export function agingBucketsMap(
  invoices: Invoice[],
  payments: Payment[],
  asOfISO = todayISO()
): Record<AgingBucket, number> {
  const report = buildAgingReport(invoices, payments, asOfISO);
  return {
    current: report.find((b) => b.bucket === "current")?.balanceCents ?? 0,
    "1_30": report.find((b) => b.bucket === "1_30")?.balanceCents ?? 0,
    "31_60": report.find((b) => b.bucket === "31_60")?.balanceCents ?? 0,
    "61_90": report.find((b) => b.bucket === "61_90")?.balanceCents ?? 0,
    "90_plus": report.find((b) => b.bucket === "90_plus")?.balanceCents ?? 0,
  };
}
