/**
 * Shared “as of” timestamp for fictional seed data.
 * Anchored to today (UTC noon) so demo KPIs, due dates, and cashflow stay current.
 */
export function seedAnchorISO(asOf: Date = new Date()): string {
  const d = new Date(asOf);
  d.setUTCHours(12, 0, 0, 0);
  return d.toISOString();
}
