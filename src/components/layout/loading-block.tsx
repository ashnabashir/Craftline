import { cn } from "@/lib/utils";

export function LoadingBlock({
  label = "Loading shop data…",
  className,
  rows = 4,
}: {
  label?: string;
  className?: string;
  rows?: number;
}) {
  return (
    <div className={cn("space-y-3", className)} role="status" aria-live="polite">
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className="space-y-2">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="h-10 animate-pulse rounded-md bg-secondary/80"
            style={{ width: `${92 - i * 8}%` }}
          />
        ))}
      </div>
    </div>
  );
}

export function LoadingPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="h-8 w-48 animate-pulse rounded-md bg-secondary" />
      <div className="h-4 w-72 animate-pulse rounded-md bg-secondary/70" />
      <LoadingBlock rows={6} />
    </div>
  );
}
