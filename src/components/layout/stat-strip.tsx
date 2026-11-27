import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type StatItem = {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: "default" | "forest" | "brass" | "rose";
};

const toneClass: Record<NonNullable<StatItem["tone"]>, string> = {
  default: "border-border/70",
  forest: "border-primary/30",
  brass: "border-accent/40",
  rose: "border-destructive/30",
};

export function StatStrip({
  items,
  className,
}: {
  items: StatItem[];
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid gap-3 sm:grid-cols-2 lg:grid-cols-4",
        className
      )}
    >
      {items.map((item) => (
        <div
          key={item.label}
          className={cn(
            "rounded-lg border bg-card/70 px-4 py-3 transition-colors duration-150",
            toneClass[item.tone ?? "default"]
          )}
        >
          <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {item.label}
          </div>
          <div className="mt-1 font-display text-xl font-semibold tabular-nums text-foreground">
            {item.value}
          </div>
          {item.hint ? (
            <div className="mt-1 text-xs text-muted-foreground">{item.hint}</div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
