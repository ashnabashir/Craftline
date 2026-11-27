import { formatCents } from "@/lib/money";
import type { CurrencyCode } from "@/domain/types";
import { cn } from "@/lib/utils";

export function MoneyText({
  amountCents,
  currency = "USD",
  signed,
  className,
  muted,
}: {
  amountCents: number;
  currency?: CurrencyCode;
  signed?: boolean;
  className?: string;
  muted?: boolean;
}) {
  return (
    <span
      className={cn(
        "tabular-nums tracking-tight",
        muted ? "text-muted-foreground" : "text-foreground",
        className
      )}
    >
      {formatCents(amountCents, currency, { signed })}
    </span>
  );
}
