import { v4 as uuidv4 } from "uuid";

export function newId(): string {
  return uuidv4();
}

export function shortCode(prefix: string, n: number, width = 4): string {
  return `${prefix}-${String(n).padStart(width, "0")}`;
}

export function nextSequential(existing: string[], prefix: string): string {
  let max = 0;
  const re = new RegExp(`^${prefix}-(\\d+)$`, "i");
  for (const value of existing) {
    const m = value.match(re);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return shortCode(prefix, max + 1);
}
