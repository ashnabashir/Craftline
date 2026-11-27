import { cn } from "@/lib/utils";
import type { BadgeTone } from "@/domain/labels";
import {
  BADGE_TONE_CLASSES,
  INVOICE_STATUS_LABELS,
  JOB_STATUS_LABELS,
  PO_STATUS_LABELS,
  QUOTE_STATUS_LABELS,
  badgeToneForInvoice,
  badgeToneForJob,
  badgeToneForQuote,
} from "@/domain/labels";
import type { InvoiceStatus, JobStatus, QuoteStatus } from "@/domain/types";

export function StatusBadge({
  label,
  tone = "neutral",
  className,
}: {
  label: string;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium transition-colors",
        BADGE_TONE_CLASSES[tone],
        className
      )}
    >
      {label}
    </span>
  );
}

export function JobStatusBadge({ status }: { status: JobStatus }) {
  return (
    <StatusBadge label={JOB_STATUS_LABELS[status].label} tone={badgeToneForJob(status)} />
  );
}

export function QuoteStatusBadge({ status }: { status: QuoteStatus }) {
  return (
    <StatusBadge label={QUOTE_STATUS_LABELS[status].label} tone={badgeToneForQuote(status)} />
  );
}

export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  return (
    <StatusBadge
      label={INVOICE_STATUS_LABELS[status].label}
      tone={badgeToneForInvoice(status)}
    />
  );
}

export function PoStatusBadge({
  status,
}: {
  status: "draft" | "ordered" | "partial" | "received" | "cancelled";
}) {
  const meta = PO_STATUS_LABELS[status];
  return <StatusBadge label={meta.label} tone={meta.tone} />;
}
