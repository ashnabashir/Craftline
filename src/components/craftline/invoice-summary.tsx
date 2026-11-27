"use client";

import type { Invoice, Payment } from "@/domain/types";
import { MoneyText } from "@/components/craftline/money-text";
import { invoiceLineTotalCents, invoiceTotals } from "@/services/costing";
import { sumCents } from "@/lib/money";
import { Separator } from "@/components/ui/separator";

export function InvoiceSummary({
  invoice,
  payments = [],
  currency = "USD",
}: {
  invoice: Invoice;
  payments?: Payment[];
  currency?: "USD" | "EUR" | "GBP" | "CAD" | "AUD";
}) {
  const totals = invoiceTotals(invoice);
  const paid = sumCents(
    payments.filter((p) => p.invoiceId === invoice.id).map((p) => p.amountCents)
  );
  const balance = Math.max(0, totals.totalCents - paid);

  return (
    <div className="space-y-4 rounded-lg border border-border/80 bg-card/70 p-4">
      <h3 className="font-display text-base font-semibold">Invoice summary</h3>
      <ul className="space-y-2 text-sm">
        {invoice.lines.map((line) => (
          <li key={line.id} className="flex items-start justify-between gap-3">
            <div>
              <div className="font-medium">{line.description || "Untitled line"}</div>
              <div className="text-xs text-muted-foreground">
                {line.quantity} ×{" "}
                <MoneyText amountCents={line.unitPriceCents} currency={currency} muted /> ·{" "}
                {line.kind}
              </div>
            </div>
            <MoneyText amountCents={invoiceLineTotalCents(line)} currency={currency} />
          </li>
        ))}
      </ul>
      <Separator />
      <dl className="space-y-1.5 text-sm">
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Subtotal</dt>
          <dd>
            <MoneyText amountCents={totals.subtotalCents} currency={currency} />
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Tax</dt>
          <dd>
            <MoneyText amountCents={totals.taxCents} currency={currency} />
          </dd>
        </div>
        <div className="flex justify-between font-semibold">
          <dt>Total</dt>
          <dd>
            <MoneyText amountCents={totals.totalCents} currency={currency} />
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Paid</dt>
          <dd>
            <MoneyText amountCents={paid} currency={currency} />
          </dd>
        </div>
        <div className="flex justify-between text-base font-semibold text-primary">
          <dt>Balance due</dt>
          <dd>
            <MoneyText amountCents={balance} currency={currency} />
          </dd>
        </div>
      </dl>
    </div>
  );
}
