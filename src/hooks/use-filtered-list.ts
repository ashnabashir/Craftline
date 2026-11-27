"use client";

import { useMemo, useState } from "react";

export function useFilteredList<T>(
  items: T[],
  predicate: (item: T, query: string) => boolean,
  initialQuery = ""
) {
  const [query, setQuery] = useState(initialQuery);

  const filtered = useMemo(() => {
    const q = query.trim();
    if (!q) return items;
    return items.filter((item) => predicate(item, q));
  }, [items, predicate, query]);

  return { query, setQuery, filtered };
}

export function matchesQuery(query: string, ...parts: Array<string | undefined | null>): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = parts.filter(Boolean).join(" ").toLowerCase();
  return hay.includes(q);
}
