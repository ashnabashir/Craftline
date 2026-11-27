import {
  addDays,
  differenceInCalendarDays,
  differenceInMinutes,
  format,
  isAfter,
  isBefore,
  isValid,
  parseISO,
  startOfDay,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  eachMonthOfInterval,
  subMonths,
} from "date-fns";

export function todayISO(): string {
  return format(new Date(), "yyyy-MM-dd");
}

export function nowISO(): string {
  return new Date().toISOString();
}

export function formatDate(iso: string, pattern = "MMM d, yyyy"): string {
  const d = parseISO(iso);
  if (!isValid(d)) return iso;
  return format(d, pattern);
}

export function formatDateTime(iso: string): string {
  const d = parseISO(iso);
  if (!isValid(d)) return iso;
  return format(d, "MMM d, yyyy · h:mm a");
}

export function addDaysISO(isoDate: string, days: number): string {
  return format(addDays(parseISO(isoDate), days), "yyyy-MM-dd");
}

export function daysUntil(isoDate: string, from = new Date()): number {
  return differenceInCalendarDays(parseISO(isoDate), startOfDay(from));
}

export function isOverdue(dueISO: string, asOf = new Date()): boolean {
  return isBefore(parseISO(dueISO), startOfDay(asOf));
}

export function clampRange(startISO: string, endISO: string): { start: Date; end: Date } {
  const start = parseISO(startISO);
  const end = parseISO(endISO);
  if (isAfter(start, end)) return { start: end, end: start };
  return { start, end };
}

export function minutesBetween(startISO: string, endISO: string): number {
  return Math.max(0, differenceInMinutes(parseISO(endISO), parseISO(startISO)));
}

export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function monthKeysBack(count: number, from = new Date()): string[] {
  const end = startOfMonth(from);
  const start = startOfMonth(subMonths(end, count - 1));
  return eachMonthOfInterval({ start, end }).map((d) => format(d, "yyyy-MM"));
}

export function daysInRange(startISO: string, endISO: string): string[] {
  const { start, end } = clampRange(startISO, endISO);
  return eachDayOfInterval({ start, end }).map((d) => format(d, "yyyy-MM-dd"));
}

export function monthBounds(monthKey: string): { start: string; end: string } {
  const start = startOfMonth(parseISO(`${monthKey}-01`));
  const end = endOfMonth(start);
  return {
    start: format(start, "yyyy-MM-dd"),
    end: format(end, "yyyy-MM-dd"),
  };
}
