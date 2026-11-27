import type {
  Invoice,
  InvoiceStatus,
  Job,
  JobStatus,
  PurchaseOrder,
  Quote,
  QuoteStatus,
} from "@/domain/types";
import { nowISO } from "@/lib/dates";

export type PoStatus = PurchaseOrder["status"];

export interface TransitionGuardResult {
  ok: boolean;
  reason: string;
}

export interface TransitionResult<T> {
  ok: boolean;
  reason: string;
  entity: T;
  from: string;
  to: string;
}

type TransitionMap<S extends string> = Record<S, readonly S[]>;

export const JOB_TRANSITIONS: TransitionMap<JobStatus> = {
  inquiry: ["quoted", "approved", "on_hold", "cancelled"],
  quoted: ["approved", "inquiry", "on_hold", "cancelled"],
  approved: ["in_production", "on_hold", "cancelled"],
  in_production: ["finishing", "on_hold", "cancelled"],
  finishing: ["ready", "in_production", "on_hold", "cancelled"],
  ready: ["delivered", "finishing", "on_hold", "cancelled"],
  delivered: ["invoiced", "paid", "on_hold"],
  invoiced: ["paid", "delivered"],
  paid: [],
  on_hold: [
    "inquiry",
    "quoted",
    "approved",
    "in_production",
    "finishing",
    "ready",
    "cancelled",
  ],
  cancelled: ["inquiry"],
};

export const QUOTE_TRANSITIONS: TransitionMap<QuoteStatus> = {
  draft: ["sent", "superseded"],
  sent: ["accepted", "declined", "expired", "superseded", "draft"],
  accepted: ["superseded"],
  declined: ["draft", "superseded"],
  expired: ["draft", "superseded"],
  superseded: [],
};

export const INVOICE_TRANSITIONS: TransitionMap<InvoiceStatus> = {
  draft: ["sent", "void"],
  sent: ["partial", "paid", "overdue", "void"],
  partial: ["paid", "overdue", "void"],
  paid: [],
  overdue: ["partial", "paid", "void"],
  void: [],
};

export const PO_TRANSITIONS: TransitionMap<PoStatus> = {
  draft: ["ordered", "cancelled"],
  ordered: ["partial", "received", "cancelled"],
  partial: ["received", "cancelled"],
  received: [],
  cancelled: ["draft"],
};

export const JOB_TRANSITION_REASONS: Partial<
  Record<JobStatus, Partial<Record<JobStatus, string>>>
> = {
  inquiry: {
    quoted: "Quote prepared for client review",
    approved: "Client approved without a formal quote",
    on_hold: "Inquiry paused",
    cancelled: "Inquiry cancelled",
  },
  quoted: {
    approved: "Client accepted the quote",
    inquiry: "Returned to inquiry for redesign",
    on_hold: "Quoted job placed on hold",
    cancelled: "Quoted job cancelled",
  },
  approved: {
    in_production: "Production started",
    on_hold: "Approved job placed on hold",
    cancelled: "Approved job cancelled",
  },
  in_production: {
    finishing: "Moved to finishing",
    on_hold: "Production paused",
    cancelled: "Production cancelled",
  },
  finishing: {
    ready: "Finishing complete; ready for pickup",
    in_production: "Returned to production for rework",
    on_hold: "Finishing paused",
    cancelled: "Job cancelled during finishing",
  },
  ready: {
    delivered: "Delivered to client",
    finishing: "Returned to finishing",
    on_hold: "Ready job placed on hold",
    cancelled: "Ready job cancelled",
  },
  delivered: {
    invoiced: "Invoice issued",
    paid: "Paid without separate invoice tracking",
    on_hold: "Delivery dispute; placed on hold",
  },
  invoiced: {
    paid: "Invoice paid in full",
    delivered: "Invoice reversed; back to delivered",
  },
  on_hold: {
    inquiry: "Resumed as inquiry",
    quoted: "Resumed as quoted",
    approved: "Resumed as approved",
    in_production: "Resumed production",
    finishing: "Resumed finishing",
    ready: "Resumed as ready",
    cancelled: "Cancelled from hold",
  },
  cancelled: {
    inquiry: "Reopened cancelled job as inquiry",
  },
};

export const QUOTE_TRANSITION_REASONS: Partial<
  Record<QuoteStatus, Partial<Record<QuoteStatus, string>>>
> = {
  draft: {
    sent: "Quote sent to client",
    superseded: "Draft replaced by a newer version",
  },
  sent: {
    accepted: "Client accepted the quote",
    declined: "Client declined the quote",
    expired: "Quote passed validity date",
    superseded: "Replaced by a revised quote",
    draft: "Recalled to draft for edits",
  },
  accepted: {
    superseded: "Accepted quote superseded by revision",
  },
  declined: {
    draft: "Reopened declined quote as draft",
    superseded: "Declined quote superseded",
  },
  expired: {
    draft: "Expired quote reopened as draft",
    superseded: "Expired quote superseded",
  },
};

export const INVOICE_TRANSITION_REASONS: Partial<
  Record<InvoiceStatus, Partial<Record<InvoiceStatus, string>>>
> = {
  draft: {
    sent: "Invoice issued to client",
    void: "Draft invoice voided",
  },
  sent: {
    partial: "Partial payment received",
    paid: "Paid in full",
    overdue: "Past due date with open balance",
    void: "Sent invoice voided",
  },
  partial: {
    paid: "Remaining balance paid",
    overdue: "Partial invoice went overdue",
    void: "Partially paid invoice voided",
  },
  overdue: {
    partial: "Payment received on overdue invoice",
    paid: "Overdue invoice paid in full",
    void: "Overdue invoice voided",
  },
};

export const PO_TRANSITION_REASONS: Partial<
  Record<PoStatus, Partial<Record<PoStatus, string>>>
> = {
  draft: {
    ordered: "Purchase order sent to supplier",
    cancelled: "Draft PO cancelled",
  },
  ordered: {
    partial: "Partial shipment received",
    received: "Fully received",
    cancelled: "Order cancelled with supplier",
  },
  partial: {
    received: "Remaining lines received",
    cancelled: "Partial PO cancelled",
  },
  cancelled: {
    draft: "Cancelled PO reopened as draft",
  },
};

function reasonFor<S extends string>(
  map: Partial<Record<S, Partial<Record<S, string>>>>,
  from: S,
  to: S,
  fallback: string
): string {
  return map[from]?.[to] ?? fallback;
}

export function canTransitionJob(from: JobStatus, to: JobStatus): TransitionGuardResult {
  if (from === to) {
    return { ok: false, reason: `Job is already ${from}` };
  }
  const allowed = JOB_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    return {
      ok: false,
      reason: `Cannot move job from ${from} to ${to}. Allowed: ${allowed.join(", ") || "none"}`,
    };
  }
  return {
    ok: true,
    reason: reasonFor(JOB_TRANSITION_REASONS, from, to, `Job ${from} → ${to}`),
  };
}

export function canTransitionQuote(
  from: QuoteStatus,
  to: QuoteStatus
): TransitionGuardResult {
  if (from === to) {
    return { ok: false, reason: `Quote is already ${from}` };
  }
  const allowed = QUOTE_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    return {
      ok: false,
      reason: `Cannot move quote from ${from} to ${to}. Allowed: ${allowed.join(", ") || "none"}`,
    };
  }
  return {
    ok: true,
    reason: reasonFor(QUOTE_TRANSITION_REASONS, from, to, `Quote ${from} → ${to}`),
  };
}

export function canTransitionInvoice(
  from: InvoiceStatus,
  to: InvoiceStatus
): TransitionGuardResult {
  if (from === to) {
    return { ok: false, reason: `Invoice is already ${from}` };
  }
  const allowed = INVOICE_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    return {
      ok: false,
      reason: `Cannot move invoice from ${from} to ${to}. Allowed: ${allowed.join(", ") || "none"}`,
    };
  }
  return {
    ok: true,
    reason: reasonFor(
      INVOICE_TRANSITION_REASONS,
      from,
      to,
      `Invoice ${from} → ${to}`
    ),
  };
}

export function canTransitionPurchaseOrder(
  from: PoStatus,
  to: PoStatus
): TransitionGuardResult {
  if (from === to) {
    return { ok: false, reason: `Purchase order is already ${from}` };
  }
  const allowed = PO_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    return {
      ok: false,
      reason: `Cannot move PO from ${from} to ${to}. Allowed: ${allowed.join(", ") || "none"}`,
    };
  }
  return {
    ok: true,
    reason: reasonFor(PO_TRANSITION_REASONS, from, to, `PO ${from} → ${to}`),
  };
}

export function allowedJobTransitions(from: JobStatus): JobStatus[] {
  return [...(JOB_TRANSITIONS[from] ?? [])];
}

export function allowedQuoteTransitions(from: QuoteStatus): QuoteStatus[] {
  return [...(QUOTE_TRANSITIONS[from] ?? [])];
}

export function allowedInvoiceTransitions(from: InvoiceStatus): InvoiceStatus[] {
  return [...(INVOICE_TRANSITIONS[from] ?? [])];
}

export function allowedPoTransitions(from: PoStatus): PoStatus[] {
  return [...(PO_TRANSITIONS[from] ?? [])];
}

export function transitionJob(
  job: Job,
  to: JobStatus,
  opts?: { at?: string; force?: boolean; reason?: string }
): TransitionResult<Job> {
  const gate = opts?.force
    ? { ok: true, reason: opts.reason ?? `Forced job ${job.status} → ${to}` }
    : canTransitionJob(job.status, to);
  if (!gate.ok) {
    return {
      ok: false,
      reason: gate.reason,
      entity: job,
      from: job.status,
      to,
    };
  }
  const at = opts?.at ?? nowISO();
  const next: Job = {
    ...job,
    status: to,
    deliveredAt:
      to === "delivered" ? job.deliveredAt ?? at : job.deliveredAt,
    updatedAt: at,
  };
  return {
    ok: true,
    reason: opts?.reason ?? gate.reason,
    entity: next,
    from: job.status,
    to,
  };
}

export function transitionQuote(
  quote: Quote,
  to: QuoteStatus,
  opts?: { at?: string; force?: boolean; reason?: string }
): TransitionResult<Quote> {
  const gate = opts?.force
    ? { ok: true, reason: opts.reason ?? `Forced quote ${quote.status} → ${to}` }
    : canTransitionQuote(quote.status, to);
  if (!gate.ok) {
    return {
      ok: false,
      reason: gate.reason,
      entity: quote,
      from: quote.status,
      to,
    };
  }
  const at = opts?.at ?? nowISO();
  const next: Quote = {
    ...quote,
    status: to,
    sentAt: to === "sent" ? quote.sentAt ?? at : quote.sentAt,
    acceptedAt: to === "accepted" ? quote.acceptedAt ?? at : quote.acceptedAt,
    updatedAt: at,
  };
  return {
    ok: true,
    reason: opts?.reason ?? gate.reason,
    entity: next,
    from: quote.status,
    to,
  };
}

export function transitionInvoice(
  invoice: Invoice,
  to: InvoiceStatus,
  opts?: { at?: string; force?: boolean; reason?: string }
): TransitionResult<Invoice> {
  const gate = opts?.force
    ? {
        ok: true,
        reason: opts.reason ?? `Forced invoice ${invoice.status} → ${to}`,
      }
    : canTransitionInvoice(invoice.status, to);
  if (!gate.ok) {
    return {
      ok: false,
      reason: gate.reason,
      entity: invoice,
      from: invoice.status,
      to,
    };
  }
  const at = opts?.at ?? nowISO();
  const next: Invoice = {
    ...invoice,
    status: to,
    paidAt: to === "paid" ? invoice.paidAt ?? at : to === "void" ? undefined : invoice.paidAt,
    updatedAt: at,
  };
  return {
    ok: true,
    reason: opts?.reason ?? gate.reason,
    entity: next,
    from: invoice.status,
    to,
  };
}

export function transitionPurchaseOrder(
  po: PurchaseOrder,
  to: PoStatus,
  opts?: { at?: string; force?: boolean; reason?: string }
): TransitionResult<PurchaseOrder> {
  const gate = opts?.force
    ? { ok: true, reason: opts.reason ?? `Forced PO ${po.status} → ${to}` }
    : canTransitionPurchaseOrder(po.status, to);
  if (!gate.ok) {
    return {
      ok: false,
      reason: gate.reason,
      entity: po,
      from: po.status,
      to,
    };
  }
  const at = opts?.at ?? nowISO();
  const next: PurchaseOrder = {
    ...po,
    status: to,
    orderedAt: to === "ordered" ? po.orderedAt ?? at : po.orderedAt,
    receivedAt: to === "received" ? po.receivedAt ?? at : po.receivedAt,
    updatedAt: at,
  };
  return {
    ok: true,
    reason: opts?.reason ?? gate.reason,
    entity: next,
    from: po.status,
    to,
  };
}

export function isTerminalJobStatus(status: JobStatus): boolean {
  return status === "paid" || status === "cancelled";
}

export function isTerminalQuoteStatus(status: QuoteStatus): boolean {
  return status === "superseded";
}

export function isTerminalInvoiceStatus(status: InvoiceStatus): boolean {
  return status === "paid" || status === "void";
}

export function isTerminalPoStatus(status: PoStatus): boolean {
  return status === "received" || status === "cancelled";
}

export function jobStatusPath(from: JobStatus, to: JobStatus): JobStatus[] | null {
  if (from === to) return [from];
  const queue: JobStatus[][] = [[from]];
  const seen = new Set<JobStatus>([from]);
  while (queue.length) {
    const path = queue.shift()!;
    const current = path[path.length - 1];
    for (const next of JOB_TRANSITIONS[current] ?? []) {
      if (seen.has(next)) continue;
      const nextPath = [...path, next];
      if (next === to) return nextPath;
      seen.add(next);
      queue.push(nextPath);
    }
  }
  return null;
}

export function describeTransitionPath(path: string[] | null): string {
  if (!path?.length) return "No transition path";
  return path.join(" → ");
}

export function assertCanTransitionJob(from: JobStatus, to: JobStatus): void {
  const gate = canTransitionJob(from, to);
  if (!gate.ok) throw new Error(gate.reason);
}

export function assertCanTransitionQuote(from: QuoteStatus, to: QuoteStatus): void {
  const gate = canTransitionQuote(from, to);
  if (!gate.ok) throw new Error(gate.reason);
}

export function assertCanTransitionInvoice(
  from: InvoiceStatus,
  to: InvoiceStatus
): void {
  const gate = canTransitionInvoice(from, to);
  if (!gate.ok) throw new Error(gate.reason);
}

export function assertCanTransitionPo(from: PoStatus, to: PoStatus): void {
  const gate = canTransitionPurchaseOrder(from, to);
  if (!gate.ok) throw new Error(gate.reason);
}

export function nextLogicalJobStatus(status: JobStatus): JobStatus | null {
  const sequence: JobStatus[] = [
    "inquiry",
    "quoted",
    "approved",
    "in_production",
    "finishing",
    "ready",
    "delivered",
    "invoiced",
    "paid",
  ];
  const idx = sequence.indexOf(status);
  if (idx < 0 || idx >= sequence.length - 1) return null;
  const next = sequence[idx + 1];
  return canTransitionJob(status, next).ok ? next : null;
}

export function syncInvoiceStatusFromBalance(input: {
  status: InvoiceStatus;
  totalCents: number;
  paidCents: number;
  dueAt: string;
  asOfISO?: string;
}): InvoiceStatus {
  if (input.status === "void" || input.status === "draft") return input.status;
  const paid = Math.max(0, input.paidCents);
  const total = Math.max(0, input.totalCents);
  if (total > 0 && paid >= total) return "paid";
  if (paid > 0 && paid < total) {
    const overdue = input.dueAt < (input.asOfISO ?? nowISO().slice(0, 10));
    return overdue ? "overdue" : "partial";
  }
  if (
    input.dueAt < (input.asOfISO ?? nowISO().slice(0, 10)) &&
    paid < total
  ) {
    return "overdue";
  }
  return input.status === "overdue" ? "sent" : input.status;
}

export function bulkTransitionJobs(
  jobs: Job[],
  to: JobStatus,
  opts?: { force?: boolean }
): { updated: Job[]; rejected: Array<{ job: Job; reason: string }> } {
  const updated: Job[] = [];
  const rejected: Array<{ job: Job; reason: string }> = [];
  for (const job of jobs ?? []) {
    const result = transitionJob(job, to, { force: opts?.force });
    if (result.ok) updated.push(result.entity);
    else rejected.push({ job, reason: result.reason });
  }
  return { updated, rejected };
}
