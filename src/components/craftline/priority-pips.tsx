"use client";

import { PRIORITY_LABELS } from "@/domain/labels";
import { cn } from "@/lib/utils";

export function PriorityPips({
  value,
  onChange,
  readOnly,
  className,
}: {
  value: 1 | 2 | 3 | 4 | 5;
  onChange?: (value: 1 | 2 | 3 | 4 | 5) => void;
  readOnly?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("inline-flex items-center gap-1", className)} title={PRIORITY_LABELS[value]}>
      {([1, 2, 3, 4, 5] as const).map((n) => {
        const filled = n <= value;
        const Comp = readOnly || !onChange ? "span" : "button";
        return (
          <Comp
            key={n}
            type={Comp === "button" ? "button" : undefined}
            aria-label={`Priority ${n} · ${PRIORITY_LABELS[n]}`}
            onClick={
              Comp === "button"
                ? () => onChange?.(n)
                : undefined
            }
            className={cn(
              "size-2.5 rounded-full transition-all duration-150",
              filled ? "bg-accent scale-110" : "bg-border",
              Comp === "button" && "hover:scale-125"
            )}
          />
        );
      })}
      <span className="ml-1.5 text-xs text-muted-foreground">{PRIORITY_LABELS[value]}</span>
    </div>
  );
}
