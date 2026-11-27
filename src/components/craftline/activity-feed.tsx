"use client";

import type { ActivityEvent } from "@/domain/types";
import { ACTIVITY_KIND_LABELS } from "@/domain/labels";
import { DateText } from "@/components/craftline/date-text";
import { EmptyState } from "@/components/layout/empty-state";
import { cn } from "@/lib/utils";

export function ActivityFeed({
  events,
  limit = 20,
  className,
}: {
  events: ActivityEvent[];
  limit?: number;
  className?: string;
}) {
  const items = events.slice(0, limit);

  if (items.length === 0) {
    return (
      <EmptyState
        title="No activity yet"
        description="Creates, status changes, payments, and time logs will show up here."
        className={className}
      />
    );
  }

  return (
    <ol className={cn("space-y-0 divide-y divide-border/70 rounded-lg border border-border/80 bg-card/60", className)}>
      {items.map((event) => (
        <li key={event.id} className="list-row px-4 py-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-foreground">{event.summary}</div>
              {event.detail ? (
                <p className="mt-0.5 text-xs text-muted-foreground">{event.detail}</p>
              ) : null}
              <div className="mt-1 text-[11px] uppercase tracking-wide text-muted-foreground">
                {ACTIVITY_KIND_LABELS[event.kind]} · {event.entityType}
              </div>
            </div>
            <DateText value={event.at} withTime className="shrink-0 text-xs text-muted-foreground" />
          </div>
        </li>
      ))}
    </ol>
  );
}
