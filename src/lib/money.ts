import type { CurrencyCode, Money } from "@/domain/types";

const SYMBOLS: Record<CurrencyCode, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  CAD: "CA$",
  AUD: "A$",
};

export function money(amountCents: number, currency: CurrencyCode = "USD"): Money {
  return { amountCents: Math.round(amountCents), currency };
}

export function addMoney(a: Money, b: Money): Money {
  if (a.currency !== b.currency) {
    throw new Error(`Currency mismatch: ${a.currency} vs ${b.currency}`);
  }
  return money(a.amountCents + b.amountCents, a.currency);
}

export function subMoney(a: Money, b: Money): Money {
  if (a.currency !== b.currency) {
    throw new Error(`Currency mismatch: ${a.currency} vs ${b.currency}`);
  }
  return money(a.amountCents - b.amountCents, a.currency);
}

export function mulMoney(a: Money, factor: number): Money {
  return money(a.amountCents * factor, a.currency);
}

export function applyBps(amountCents: number, bps: number): number {
  return Math.round((amountCents * bps) / 10_000);
}

export function withMarkup(costCents: number, markupBps: number): number {
  return costCents + applyBps(costCents, markupBps);
}

export function withTax(subtotalCents: number, taxRateBps: number): {
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
} {
  const taxCents = applyBps(subtotalCents, taxRateBps);
  return {
    subtotalCents,
    taxCents,
    totalCents: subtotalCents + taxCents,
  };
}

export function formatCents(
  amountCents: number,
  currency: CurrencyCode = "USD",
  opts?: { signed?: boolean }
): string {
  const sign = amountCents < 0 ? "-" : opts?.signed && amountCents > 0 ? "+" : "";
  const abs = Math.abs(amountCents);
  const dollars = (abs / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sign}${SYMBOLS[currency]}${dollars}`;
}

export function formatMoney(m: Money, opts?: { signed?: boolean }): string {
  return formatCents(m.amountCents, m.currency, opts);
}

export function parseDollarsToCents(input: string): number | null {
  const cleaned = input.replace(/[^0-9.-]/g, "");
  if (!cleaned || cleaned === "-" || cleaned === ".") return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

export function percentFromBps(bps: number): string {
  return `${(bps / 100).toFixed(bps % 100 === 0 ? 0 : 2)}%`;
}

export function marginBps(revenueCents: number, costCents: number): number {
  if (revenueCents <= 0) return 0;
  return Math.round(((revenueCents - costCents) / revenueCents) * 10_000);
}

export function sumCents(values: number[]): number {
  return values.reduce((acc, v) => acc + v, 0);
}
