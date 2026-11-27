import type { Address } from "@/domain/types";
import { parseDollarsToCents } from "@/lib/money";

export function emptyAddress(country = "US"): Address {
  return {
    line1: "",
    city: "",
    region: "",
    postalCode: "",
    country,
  };
}

export function parseTags(input: string): string[] {
  return input
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}

export function joinTags(tags: string[]): string {
  return tags.join(", ");
}

export function dollarsFieldValue(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function readDollarsField(input: string, fallback = 0): number {
  return parseDollarsToCents(input) ?? fallback;
}

export function clampInt(value: string | number, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function optionalId(value: string | undefined | null): string | undefined {
  if (!value || value === "none") return undefined;
  return value;
}

export type FormErrors = Record<string, string>;

export function firstError(errors: FormErrors): string | null {
  const key = Object.keys(errors)[0];
  return key ? errors[key] : null;
}

export function validateRequiredFields(
  fields: Record<string, string>,
  labels?: Record<string, string>
): FormErrors {
  const errors: FormErrors = {};
  for (const [key, value] of Object.entries(fields)) {
    if (!value.trim()) {
      errors[key] = `${labels?.[key] ?? key} is required`;
    }
  }
  return errors;
}
