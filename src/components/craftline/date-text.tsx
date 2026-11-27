import { formatDate, formatDateTime, daysUntil, isOverdue } from "@/lib/dates";
import { cn } from "@/lib/utils";

export function DateText({
  value,
  withTime,
  className,
}: {
  value?: string | null;
  withTime?: boolean;
  className?: string;
}) {
  if (!value) return <span className={cn("text-muted-foreground", className)}>—</span>;
  return (
    <time dateTime={value} className={cn("tabular-nums", className)}>
      {withTime ? formatDateTime(value) : formatDate(value)}
    </time>
  );
}

export function DueDateText({ value, className }: { value?: string; className?: string }) {
  if (!value) return <span className="text-muted-foreground">—</span>;
  const overdue = isOverdue(value);
  const days = daysUntil(value);
  let hint = "";
  if (overdue) hint = `${Math.abs(days)}d overdue`;
  else if (days === 0) hint = "due today";
  else if (days <= 7) hint = `in ${days}d`;

  return (
    <span className={cn("inline-flex flex-col", className)}>
      <DateText value={value} />
      {hint ? (
        <span
          className={cn(
            "text-[11px]",
            overdue ? "text-destructive" : "text-muted-foreground"
          )}
        >
          {hint}
        </span>
      ) : null}
    </span>
  );
}
