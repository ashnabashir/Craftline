import type {
  ActivityEvent,
  ActivityKind,
  Client,
  Expense,
  Invoice,
  InvoiceStatus,
  Job,
  JobStatus,
  Material,
  Payment,
  Quote,
  QuoteStatus,
  TimeEntry,
} from "@/domain/types";
import { formatCents } from "@/lib/money";
import { formatDate, formatMinutes, nowISO } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { computeInvoiceTotals, computeQuoteTotals } from "@/services/costing";

export type ActivityEntityType = ActivityEvent["entityType"];

export interface ActivityBuildInput {
  kind: ActivityKind;
  entityType: ActivityEntityType;
  entityId: string;
  summary: string;
  detail?: string;
  at?: string;
  id?: string;
}

export function buildActivityEvent(input: ActivityBuildInput): ActivityEvent {
  return {
    id: input.id ?? newId(),
    kind: input.kind,
    entityType: input.entityType,
    entityId: input.entityId,
    summary: input.summary.trim(),
    detail: input.detail?.trim() || undefined,
    at: input.at ?? nowISO(),
  };
}

export function activityCreated(
  entityType: ActivityEntityType,
  entityId: string,
  label: string,
  opts?: { detail?: string; at?: string }
): ActivityEvent {
  return buildActivityEvent({
    kind: "created",
    entityType,
    entityId,
    summary: `Created ${entityType} ${label}`,
    detail: opts?.detail,
    at: opts?.at,
  });
}

export function activityUpdated(
  entityType: ActivityEntityType,
  entityId: string,
  label: string,
  changedFields: string[],
  opts?: { at?: string }
): ActivityEvent {
  return buildActivityEvent({
    kind: "updated",
    entityType,
    entityId,
    summary: `Updated ${entityType} ${label}`,
    detail: changedFields.length
      ? `Changed: ${changedFields.join(", ")}`
      : undefined,
    at: opts?.at,
  });
}

export function activityStatusChange(
  entityType: Extract<ActivityEntityType, "job" | "quote" | "invoice">,
  entityId: string,
  label: string,
  from: string,
  to: string,
  opts?: { reason?: string; at?: string }
): ActivityEvent {
  return buildActivityEvent({
    kind: "status_change",
    entityType,
    entityId,
    summary: `${label}: ${from} → ${to}`,
    detail: opts?.reason,
    at: opts?.at,
  });
}

export function activityNote(
  entityType: ActivityEntityType,
  entityId: string,
  note: string,
  opts?: { at?: string }
): ActivityEvent {
  const trimmed = note.trim();
  return buildActivityEvent({
    kind: "note",
    entityType,
    entityId,
    summary: trimmed.length > 80 ? `${trimmed.slice(0, 77)}...` : trimmed,
    detail: trimmed.length > 80 ? trimmed : undefined,
    at: opts?.at,
  });
}

export function forClientCreated(client: Client): ActivityEvent {
  return activityCreated("client", client.id, client.displayName, {
    detail: client.company
      ? `${client.company} · ${client.email}`
      : client.email,
    at: client.createdAt,
  });
}

export function forClientUpdated(
  client: Client,
  changedFields: string[]
): ActivityEvent {
  return activityUpdated("client", client.id, client.displayName, changedFields, {
    at: client.updatedAt,
  });
}

export function forJobCreated(job: Job): ActivityEvent {
  return activityCreated("job", job.id, `${job.number} ${job.title}`, {
    detail: `Status ${job.status}; due ${formatDate(job.dueDate)}`,
    at: job.createdAt,
  });
}

export function forJobUpdated(job: Job, changedFields: string[]): ActivityEvent {
  return activityUpdated("job", job.id, job.number, changedFields, {
    at: job.updatedAt,
  });
}

export function forJobStatusChange(
  job: Job,
  from: JobStatus,
  to: JobStatus,
  reason?: string
): ActivityEvent {
  return activityStatusChange("job", job.id, job.number, from, to, {
    reason,
    at: job.updatedAt,
  });
}

export function forQuoteCreated(quote: Quote): ActivityEvent {
  const totals = computeQuoteTotals(quote);
  return activityCreated("quote", quote.id, quote.number, {
    detail: `${quote.title} · ${formatCents(totals.totalCents)}`,
    at: quote.createdAt,
  });
}

export function forQuoteSent(quote: Quote): ActivityEvent {
  const totals = computeQuoteTotals(quote);
  return buildActivityEvent({
    kind: "quote_sent",
    entityType: "quote",
    entityId: quote.id,
    summary: `Sent quote ${quote.number}`,
    detail: `${formatCents(totals.totalCents)} · valid until ${formatDate(quote.validUntil)}`,
    at: quote.sentAt ?? quote.updatedAt,
  });
}

export function forQuoteStatusChange(
  quote: Quote,
  from: QuoteStatus,
  to: QuoteStatus,
  reason?: string
): ActivityEvent {
  return activityStatusChange("quote", quote.id, quote.number, from, to, {
    reason,
    at: quote.updatedAt,
  });
}

export function forQuoteAccepted(quote: Quote): ActivityEvent {
  return forQuoteStatusChange(quote, "sent", "accepted", "Client accepted quote");
}

export function forInvoiceCreated(invoice: Invoice): ActivityEvent {
  const totals = computeInvoiceTotals(invoice);
  return activityCreated("invoice", invoice.id, invoice.number, {
    detail: `${invoice.title} · ${formatCents(totals.totalCents)} due ${formatDate(invoice.dueAt)}`,
    at: invoice.createdAt,
  });
}

export function forInvoiceSent(invoice: Invoice): ActivityEvent {
  const totals = computeInvoiceTotals(invoice);
  return buildActivityEvent({
    kind: "invoice_sent",
    entityType: "invoice",
    entityId: invoice.id,
    summary: `Sent invoice ${invoice.number}`,
    detail: `${formatCents(totals.totalCents)} · due ${formatDate(invoice.dueAt)}`,
    at: invoice.updatedAt,
  });
}

export function forInvoiceStatusChange(
  invoice: Invoice,
  from: InvoiceStatus,
  to: InvoiceStatus,
  reason?: string
): ActivityEvent {
  return activityStatusChange("invoice", invoice.id, invoice.number, from, to, {
    reason,
    at: invoice.updatedAt,
  });
}

export function forPaymentReceived(payment: Payment, invoiceNumber?: string): ActivityEvent {
  return buildActivityEvent({
    kind: "payment",
    entityType: "payment",
    entityId: payment.id,
    summary: `Payment ${formatCents(payment.amountCents)} received`,
    detail: [
      invoiceNumber ? `Invoice ${invoiceNumber}` : `Invoice ${payment.invoiceId}`,
      payment.method,
      payment.reference ? `ref ${payment.reference}` : null,
    ]
      .filter(Boolean)
      .join(" · "),
    at: payment.createdAt,
  });
}

export function forMaterialCreated(material: Material): ActivityEvent {
  return activityCreated("material", material.id, `${material.sku} ${material.name}`, {
    detail: `${material.category} · on hand ${material.onHand}`,
    at: material.createdAt,
  });
}

export function forMaterialUpdated(
  material: Material,
  changedFields: string[]
): ActivityEvent {
  return activityUpdated("material", material.id, material.sku, changedFields, {
    at: material.updatedAt,
  });
}

export function forMaterialUse(input: {
  material: Material;
  quantity: number;
  job?: Pick<Job, "id" | "number">;
  at?: string;
}): ActivityEvent {
  return buildActivityEvent({
    kind: "material_use",
    entityType: "material",
    entityId: input.material.id,
    summary: `Used ${input.quantity} ${input.material.unit} of ${input.material.name}`,
    detail: input.job ? `Job ${input.job.number}` : undefined,
    at: input.at,
  });
}

export function forMaterialReceived(input: {
  material: Material;
  quantity: number;
  unitCostCents: number;
  poNumber?: string;
  at?: string;
}): ActivityEvent {
  return buildActivityEvent({
    kind: "updated",
    entityType: "material",
    entityId: input.material.id,
    summary: `Received ${input.quantity} ${input.material.unit} of ${input.material.sku}`,
    detail: [
      `Unit cost ${formatCents(input.unitCostCents)}`,
      input.poNumber ? `PO ${input.poNumber}` : null,
    ]
      .filter(Boolean)
      .join(" · "),
    at: input.at,
  });
}

export function forTimeLogged(entry: TimeEntry, jobNumber?: string): ActivityEvent {
  return buildActivityEvent({
    kind: "time_logged",
    entityType: "time",
    entityId: entry.id,
    summary: `${entry.workerName} logged ${formatMinutes(entry.minutes)}`,
    detail: [
      jobNumber ? `Job ${jobNumber}` : `Job ${entry.jobId}`,
      entry.billable ? "billable" : "non-billable",
      entry.notes || null,
    ]
      .filter(Boolean)
      .join(" · "),
    at: entry.createdAt,
  });
}

export function forExpenseCreated(expense: Expense): ActivityEvent {
  return activityCreated("expense", expense.id, expense.description, {
    detail: `${expense.category} · ${expense.vendor} · ${formatCents(expense.amountCents)}`,
    at: expense.createdAt,
  });
}

export function forBomReserved(job: Job, lineCount: number): ActivityEvent {
  return buildActivityEvent({
    kind: "material_use",
    entityType: "job",
    entityId: job.id,
    summary: `Reserved materials for ${job.number}`,
    detail: `${lineCount} BOM line(s)`,
  });
}

export function forBomReleased(job: Job, lineCount: number): ActivityEvent {
  return buildActivityEvent({
    kind: "updated",
    entityType: "job",
    entityId: job.id,
    summary: `Released material reservations for ${job.number}`,
    detail: `${lineCount} BOM line(s)`,
  });
}

export function forJobDelivered(job: Job): ActivityEvent {
  return activityStatusChange(
    "job",
    job.id,
    job.number,
    "ready",
    "delivered",
    {
      reason: job.deliveredAt
        ? `Delivered at ${job.deliveredAt}`
        : "Marked delivered",
      at: job.deliveredAt ?? job.updatedAt,
    }
  );
}

export function forDepositInvoice(invoice: Invoice): ActivityEvent {
  const deposit = invoice.lines
    .filter((l) => l.kind === "deposit")
    .reduce((sum, l) => sum + l.quantity * l.unitPriceCents, 0);
  return buildActivityEvent({
    kind: "created",
    entityType: "invoice",
    entityId: invoice.id,
    summary: `Deposit invoice ${invoice.number}`,
    detail: formatCents(deposit),
    at: invoice.createdAt,
  });
}

export function forOverdueMarked(invoice: Invoice, daysPastDue: number): ActivityEvent {
  return activityStatusChange(
    "invoice",
    invoice.id,
    invoice.number,
    invoice.status === "overdue" ? "sent" : invoice.status,
    "overdue",
    {
      reason: `${daysPastDue} day(s) past due`,
      at: invoice.updatedAt,
    }
  );
}

export function forQuoteSuperseded(
  oldQuote: Quote,
  newQuote: Quote
): ActivityEvent[] {
  return [
    activityStatusChange(
      "quote",
      oldQuote.id,
      oldQuote.number,
      oldQuote.status,
      "superseded",
      { reason: `Replaced by ${newQuote.number}` }
    ),
    activityCreated("quote", newQuote.id, newQuote.number, {
      detail: `Revision of ${oldQuote.number}`,
    }),
  ];
}

export function forSettingsUpdated(changedFields: string[]): ActivityEvent {
  return buildActivityEvent({
    kind: "updated",
    entityType: "client",
    entityId: "studio-settings",
    summary: "Studio settings updated",
    detail: changedFields.length ? `Changed: ${changedFields.join(", ")}` : undefined,
  });
}

export function sortActivity(
  events: ActivityEvent[],
  direction: "asc" | "desc" = "desc"
): ActivityEvent[] {
  const sorted = [...events].sort((a, b) => a.at.localeCompare(b.at));
  return direction === "desc" ? sorted.reverse() : sorted;
}

export function filterActivity(
  events: ActivityEvent[],
  opts?: {
    entityType?: ActivityEntityType | ActivityEntityType[];
    entityId?: string;
    kind?: ActivityKind | ActivityKind[];
    fromISO?: string;
    toISO?: string;
    query?: string;
  }
): ActivityEvent[] {
  const types = opts?.entityType
    ? new Set(Array.isArray(opts.entityType) ? opts.entityType : [opts.entityType])
    : null;
  const kinds = opts?.kind
    ? new Set(Array.isArray(opts.kind) ? opts.kind : [opts.kind])
    : null;
  const q = opts?.query?.trim().toLowerCase();

  return (events ?? []).filter((event) => {
    if (types && !types.has(event.entityType)) return false;
    if (opts?.entityId && event.entityId !== opts.entityId) return false;
    if (kinds && !kinds.has(event.kind)) return false;
    if (opts?.fromISO && event.at < opts.fromISO) return false;
    if (opts?.toISO && event.at > opts.toISO) return false;
    if (q) {
      const blob = `${event.summary} ${event.detail ?? ""}`.toLowerCase();
      if (!blob.includes(q)) return false;
    }
    return true;
  });
}

export function activityForEntity(
  events: ActivityEvent[],
  entityType: ActivityEntityType,
  entityId: string
): ActivityEvent[] {
  return sortActivity(
    filterActivity(events, { entityType, entityId }),
    "desc"
  );
}

export function latestActivity(
  events: ActivityEvent[],
  limit = 20
): ActivityEvent[] {
  return sortActivity(events, "desc").slice(0, limit);
}

export function groupActivityByDay(
  events: ActivityEvent[]
): Array<{ day: string; events: ActivityEvent[] }> {
  const map = new Map<string, ActivityEvent[]>();
  for (const event of sortActivity(events, "desc")) {
    const day = event.at.slice(0, 10);
    const list = map.get(day) ?? [];
    list.push(event);
    map.set(day, list);
  }
  return [...map.entries()].map(([day, dayEvents]) => ({ day, events: dayEvents }));
}

export function summarizeActivityKinds(
  events: ActivityEvent[]
): Record<ActivityKind, number> {
  const summary: Record<ActivityKind, number> = {
    created: 0,
    updated: 0,
    status_change: 0,
    note: 0,
    payment: 0,
    material_use: 0,
    time_logged: 0,
    quote_sent: 0,
    invoice_sent: 0,
  };
  for (const event of events ?? []) {
    summary[event.kind] += 1;
  }
  return summary;
}

export function diffChangedFields<T extends Record<string, unknown>>(
  before: T,
  after: T,
  keys?: (keyof T & string)[]
): string[] {
  const watch = keys ?? (Object.keys(after) as (keyof T & string)[]);
  const changed: string[] = [];
  for (const key of watch) {
    const a = before[key];
    const b = after[key];
    if (JSON.stringify(a) !== JSON.stringify(b)) changed.push(key);
  }
  return changed;
}

export function buildJobTimeline(
  job: Job,
  related: {
    quotes?: Quote[];
    invoices?: Invoice[];
    payments?: Payment[];
    timeEntries?: TimeEntry[];
    extras?: ActivityEvent[];
  } = {}
): ActivityEvent[] {
  const events: ActivityEvent[] = [forJobCreated(job)];

  for (const quote of related.quotes ?? []) {
    if (quote.jobId !== job.id) continue;
    events.push(forQuoteCreated(quote));
    if (quote.sentAt) events.push(forQuoteSent(quote));
    if (quote.status === "accepted") events.push(forQuoteAccepted(quote));
  }

  for (const invoice of related.invoices ?? []) {
    if (invoice.jobId !== job.id) continue;
    events.push(forInvoiceCreated(invoice));
    if (invoice.status !== "draft") events.push(forInvoiceSent(invoice));
  }

  const invoiceNumbers = new Map(
    (related.invoices ?? []).map((i) => [i.id, i.number])
  );
  for (const payment of related.payments ?? []) {
    if (![...(invoiceNumbers.keys())].includes(payment.invoiceId)) continue;
    events.push(
      forPaymentReceived(payment, invoiceNumbers.get(payment.invoiceId))
    );
  }

  for (const entry of related.timeEntries ?? []) {
    if (entry.jobId !== job.id) continue;
    events.push(forTimeLogged(entry, job.number));
  }

  if (related.extras?.length) events.push(...related.extras);
  return sortActivity(events, "asc");
}

export function mergeActivityFeeds(
  ...feeds: ActivityEvent[][]
): ActivityEvent[] {
  return sortActivity(feeds.flat(), "desc");
}

export function activityEquals(a: ActivityEvent, b: ActivityEvent): boolean {
  return (
    a.kind === b.kind &&
    a.entityType === b.entityType &&
    a.entityId === b.entityId &&
    a.summary === b.summary &&
    (a.detail ?? "") === (b.detail ?? "") &&
    a.at === b.at
  );
}

export function dedupeActivity(events: ActivityEvent[]): ActivityEvent[] {
  const seen = new Set<string>();
  const result: ActivityEvent[] = [];
  for (const event of sortActivity(events, "desc")) {
    const key = `${event.kind}|${event.entityType}|${event.entityId}|${event.summary}|${event.at}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(event);
  }
  return result;
}
