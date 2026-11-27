import type {
  ActivityEvent,
  Client,
  Invoice,
  Job,
  Material,
  Quote,
} from "@/domain/types";
import { SEARCH_MIN_QUERY_LENGTH, SEARCH_RESULT_LIMIT_DEFAULT } from "@/domain/constants";
import { computeInvoiceTotals, computeQuoteTotals } from "@/services/costing";
import { formatCents } from "@/lib/money";
import { daysUntil, todayISO } from "@/lib/dates";

export type SearchEntityType =
  | "client"
  | "job"
  | "material"
  | "invoice"
  | "quote"
  | "activity";

export interface SearchHit {
  id: string;
  entityType: SearchEntityType;
  title: string;
  subtitle: string;
  score: number;
  matchedFields: string[];
  status?: string;
  hrefHint: string;
  updatedAt?: string;
}

export interface SearchFilters {
  entityTypes?: SearchEntityType[];
  clientId?: string;
  status?: string[];
  tags?: string[];
  location?: string;
  category?: string;
  activeOnly?: boolean;
  limit?: number;
  minScore?: number;
}

export interface SearchIndex {
  clients: Client[];
  jobs: Job[];
  materials: Material[];
  invoices: Invoice[];
  quotes: Quote[];
  activity?: ActivityEvent[];
}

function normalize(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function tokenize(query: string): string[] {
  return normalize(query)
    .split(/[^a-z0-9+#.-]+/)
    .filter(Boolean);
}

function fuzzyScore(haystackRaw: string, needle: string): number {
  const haystack = normalize(haystackRaw);
  if (!needle) return 0;
  if (haystack === needle) return 100;
  if (haystack.startsWith(needle)) return 90;
  if (haystack.includes(needle)) return 75;

  // subsequence match
  let hi = 0;
  let gaps = 0;
  for (let ni = 0; ni < needle.length; ni++) {
    const ch = needle[ni];
    const found = haystack.indexOf(ch, hi);
    if (found < 0) return 0;
    gaps += found - hi;
    hi = found + 1;
  }
  const coverage = needle.length / Math.max(haystack.length, 1);
  const gapPenalty = Math.min(40, gaps * 2);
  return Math.max(10, Math.round(55 * coverage + 25 - gapPenalty));
}

function fieldScore(
  fields: Array<{ name: string; value: string; weight: number }>,
  tokens: string[]
): { score: number; matchedFields: string[] } {
  if (!tokens.length) return { score: 0, matchedFields: [] };
  const matched = new Set<string>();
  let total = 0;

  for (const token of tokens) {
    let best = 0;
    let bestField = "";
    for (const field of fields) {
      if (!field.value) continue;
      const s = fuzzyScore(field.value, token) * field.weight;
      if (s > best) {
        best = s;
        bestField = field.name;
      }
    }
    if (best > 0 && bestField) matched.add(bestField);
    total += best;
  }

  const avg = total / tokens.length;
  // bonus when all tokens match something
  const coverageBonus = matched.size >= Math.min(2, tokens.length) ? 8 : 0;
  return {
    score: Math.round(avg + coverageBonus),
    matchedFields: [...matched],
  };
}

function passFilters(
  hit: SearchHit,
  entity: Client | Job | Material | Invoice | Quote | ActivityEvent,
  filters?: SearchFilters
): boolean {
  if (!filters) return true;
  if (filters.entityTypes && !filters.entityTypes.includes(hit.entityType)) {
    return false;
  }
  if (filters.minScore != null && hit.score < filters.minScore) return false;
  if (filters.status?.length && hit.status && !filters.status.includes(hit.status)) {
    return false;
  }
  if (filters.clientId) {
    if ("clientId" in entity && entity.clientId !== filters.clientId) return false;
    if (hit.entityType === "client" && entity.id !== filters.clientId) return false;
  }
  if (filters.tags?.length && "tags" in entity) {
    const tags = (entity.tags as string[]).map((t) => t.toLowerCase());
    if (!filters.tags.every((t) => tags.includes(t.toLowerCase()))) return false;
  }
  if (filters.location && "location" in entity) {
    if (
      String((entity as Job | Material).location)
        .toLowerCase()
        .indexOf(filters.location.toLowerCase()) < 0
    ) {
      return false;
    }
  }
  if (filters.category && "category" in entity) {
    if ((entity as Material).category !== filters.category) return false;
  }
  if (filters.activeOnly) {
    if ("isActive" in entity && !(entity as Client | Material).isActive) return false;
    if (hit.entityType === "job") {
      const status = (entity as Job).status;
      if (status === "cancelled" || status === "paid") return false;
    }
  }
  return true;
}

export function searchClients(
  clients: Client[],
  query: string,
  filters?: SearchFilters
): SearchHit[] {
  const tokens = tokenize(query);
  if (normalize(query).length < SEARCH_MIN_QUERY_LENGTH) return [];
  const hits: SearchHit[] = [];
  for (const client of clients ?? []) {
    const scored = fieldScore(
      [
        { name: "displayName", value: client.displayName, weight: 1.2 },
        { name: "company", value: client.company ?? "", weight: 1 },
        { name: "email", value: client.email, weight: 0.9 },
        { name: "phone", value: client.phone, weight: 0.7 },
        { name: "tags", value: client.tags.join(" "), weight: 0.6 },
        { name: "notes", value: client.notes, weight: 0.4 },
        { name: "city", value: client.billingAddress.city, weight: 0.5 },
      ],
      tokens
    );
    if (scored.score < 20) continue;
    const hit: SearchHit = {
      id: client.id,
      entityType: "client",
      title: client.displayName,
      subtitle: [client.company, client.email].filter(Boolean).join(" · "),
      score: scored.score,
      matchedFields: scored.matchedFields,
      status: client.isActive ? "active" : "inactive",
      hrefHint: `/clients/${client.id}`,
      updatedAt: client.updatedAt,
    };
    if (passFilters(hit, client, filters)) hits.push(hit);
  }
  return hits;
}

export function searchJobs(
  jobs: Job[],
  query: string,
  filters?: SearchFilters
): SearchHit[] {
  const tokens = tokenize(query);
  if (normalize(query).length < SEARCH_MIN_QUERY_LENGTH) return [];
  const hits: SearchHit[] = [];
  for (const job of jobs ?? []) {
    const scored = fieldScore(
      [
        { name: "number", value: job.number, weight: 1.3 },
        { name: "title", value: job.title, weight: 1.2 },
        { name: "description", value: job.description, weight: 0.6 },
        { name: "tags", value: job.tags.join(" "), weight: 0.7 },
        { name: "location", value: job.location, weight: 0.6 },
        { name: "status", value: job.status.replace(/_/g, " "), weight: 0.5 },
      ],
      tokens
    );
    if (scored.score < 20) continue;
    const dueHint =
      job.dueDate != null
        ? `Due ${job.dueDate}${daysUntil(job.dueDate) < 0 ? " (overdue)" : ""}`
        : "";
    const hit: SearchHit = {
      id: job.id,
      entityType: "job",
      title: `${job.number} · ${job.title}`,
      subtitle: [job.status.replace(/_/g, " "), job.location, dueHint]
        .filter(Boolean)
        .join(" · "),
      score: scored.score,
      matchedFields: scored.matchedFields,
      status: job.status,
      hrefHint: `/jobs/${job.id}`,
      updatedAt: job.updatedAt,
    };
    if (passFilters(hit, job, filters)) hits.push(hit);
  }
  return hits;
}

export function searchMaterials(
  materials: Material[],
  query: string,
  filters?: SearchFilters
): SearchHit[] {
  const tokens = tokenize(query);
  if (normalize(query).length < SEARCH_MIN_QUERY_LENGTH) return [];
  const hits: SearchHit[] = [];
  for (const material of materials ?? []) {
    const scored = fieldScore(
      [
        { name: "sku", value: material.sku, weight: 1.4 },
        { name: "name", value: material.name, weight: 1.2 },
        { name: "description", value: material.description, weight: 0.6 },
        { name: "category", value: material.category, weight: 0.7 },
        { name: "species", value: material.species ?? "", weight: 0.8 },
        { name: "location", value: material.location, weight: 0.5 },
        { name: "tags", value: material.tags.join(" "), weight: 0.6 },
        { name: "finishType", value: material.finishType ?? "", weight: 0.5 },
      ],
      tokens
    );
    if (scored.score < 20) continue;
    const hit: SearchHit = {
      id: material.id,
      entityType: "material",
      title: `${material.sku} · ${material.name}`,
      subtitle: `${material.category} · on hand ${material.onHand} ${material.unit}`,
      score: scored.score,
      matchedFields: scored.matchedFields,
      status: material.isActive ? "active" : "inactive",
      hrefHint: `/materials/${material.id}`,
      updatedAt: material.updatedAt,
    };
    if (passFilters(hit, material, filters)) hits.push(hit);
  }
  return hits;
}

export function searchInvoices(
  invoices: Invoice[],
  query: string,
  filters?: SearchFilters
): SearchHit[] {
  const tokens = tokenize(query);
  if (normalize(query).length < SEARCH_MIN_QUERY_LENGTH) return [];
  const hits: SearchHit[] = [];
  for (const invoice of invoices ?? []) {
    const totals = computeInvoiceTotals(invoice);
    const scored = fieldScore(
      [
        { name: "number", value: invoice.number, weight: 1.4 },
        { name: "title", value: invoice.title, weight: 1.1 },
        { name: "notes", value: invoice.notes, weight: 0.4 },
        { name: "status", value: invoice.status, weight: 0.5 },
        {
          name: "lines",
          value: invoice.lines.map((l) => l.description).join(" "),
          weight: 0.5,
        },
      ],
      tokens
    );
    if (scored.score < 20) continue;
    const hit: SearchHit = {
      id: invoice.id,
      entityType: "invoice",
      title: `${invoice.number} · ${invoice.title}`,
      subtitle: `${invoice.status} · ${formatCents(totals.totalCents)} · due ${invoice.dueAt}`,
      score: scored.score,
      matchedFields: scored.matchedFields,
      status: invoice.status,
      hrefHint: `/invoices/${invoice.id}`,
      updatedAt: invoice.updatedAt,
    };
    if (passFilters(hit, invoice, filters)) hits.push(hit);
  }
  return hits;
}

export function searchQuotes(
  quotes: Quote[],
  query: string,
  filters?: SearchFilters
): SearchHit[] {
  const tokens = tokenize(query);
  if (normalize(query).length < SEARCH_MIN_QUERY_LENGTH) return [];
  const hits: SearchHit[] = [];
  for (const quote of quotes ?? []) {
    const totals = computeQuoteTotals(quote);
    const scored = fieldScore(
      [
        { name: "number", value: quote.number, weight: 1.4 },
        { name: "title", value: quote.title, weight: 1.1 },
        { name: "intro", value: quote.intro, weight: 0.5 },
        { name: "notes", value: quote.notes, weight: 0.4 },
        { name: "status", value: quote.status, weight: 0.5 },
        {
          name: "lines",
          value: quote.lines.map((l) => l.description).join(" "),
          weight: 0.5,
        },
      ],
      tokens
    );
    if (scored.score < 20) continue;
    const hit: SearchHit = {
      id: quote.id,
      entityType: "quote",
      title: `${quote.number} · ${quote.title}`,
      subtitle: `${quote.status} · ${formatCents(totals.totalCents)} · valid until ${quote.validUntil}`,
      score: scored.score,
      matchedFields: scored.matchedFields,
      status: quote.status,
      hrefHint: `/quotes/${quote.id}`,
      updatedAt: quote.updatedAt,
    };
    if (passFilters(hit, quote, filters)) hits.push(hit);
  }
  return hits;
}

export function searchActivity(
  activity: ActivityEvent[],
  query: string,
  filters?: SearchFilters
): SearchHit[] {
  const tokens = tokenize(query);
  if (normalize(query).length < SEARCH_MIN_QUERY_LENGTH) return [];
  const hits: SearchHit[] = [];
  for (const event of activity ?? []) {
    const scored = fieldScore(
      [
        { name: "summary", value: event.summary, weight: 1.2 },
        { name: "detail", value: event.detail ?? "", weight: 0.8 },
        { name: "kind", value: event.kind.replace(/_/g, " "), weight: 0.6 },
        { name: "entityType", value: event.entityType, weight: 0.5 },
      ],
      tokens
    );
    if (scored.score < 20) continue;
    const hit: SearchHit = {
      id: event.id,
      entityType: "activity",
      title: event.summary,
      subtitle: `${event.entityType} · ${event.kind} · ${event.at.slice(0, 10)}`,
      score: scored.score,
      matchedFields: scored.matchedFields,
      status: event.kind,
      hrefHint: `/${event.entityType}s/${event.entityId}`,
      updatedAt: event.at,
    };
    if (passFilters(hit, event, filters)) hits.push(hit);
  }
  return hits;
}

export function searchAll(
  index: SearchIndex,
  query: string,
  filters?: SearchFilters
): SearchHit[] {
  const limit = filters?.limit ?? SEARCH_RESULT_LIMIT_DEFAULT;
  const types = new Set(
    filters?.entityTypes ?? [
      "client",
      "job",
      "material",
      "invoice",
      "quote",
      "activity",
    ]
  );

  const hits: SearchHit[] = [];
  if (types.has("client")) hits.push(...searchClients(index.clients, query, filters));
  if (types.has("job")) hits.push(...searchJobs(index.jobs, query, filters));
  if (types.has("material")) {
    hits.push(...searchMaterials(index.materials, query, filters));
  }
  if (types.has("invoice")) {
    hits.push(...searchInvoices(index.invoices, query, filters));
  }
  if (types.has("quote")) hits.push(...searchQuotes(index.quotes, query, filters));
  if (types.has("activity") && index.activity) {
    hits.push(...searchActivity(index.activity, query, filters));
  }

  return rankSearchHits(hits).slice(0, limit);
}

export function rankSearchHits(hits: SearchHit[]): SearchHit[] {
  const typeBoost: Record<SearchEntityType, number> = {
    job: 4,
    client: 3,
    quote: 2,
    invoice: 2,
    material: 1,
    activity: 0,
  };
  return [...hits].sort((a, b) => {
    const scoreDiff = b.score + typeBoost[b.entityType] - (a.score + typeBoost[a.entityType]);
    if (scoreDiff !== 0) return scoreDiff;
    return (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "");
  });
}

export function recentActivitySearch(
  activity: ActivityEvent[],
  opts?: {
    query?: string;
    withinDays?: number;
    entityTypes?: ActivityEvent["entityType"][];
    kinds?: ActivityEvent["kind"][];
    limit?: number;
    asOfISO?: string;
  }
): ActivityEvent[] {
  const asOf = opts?.asOfISO ?? todayISO();
  const withinDays = opts?.withinDays ?? 14;
  const cutoff = (() => {
    const d = new Date(`${asOf}T12:00:00`);
    d.setDate(d.getDate() - withinDays);
    return d.toISOString();
  })();

  let rows = (activity ?? []).filter((e) => e.at >= cutoff);
  if (opts?.entityTypes?.length) {
    const set = new Set(opts.entityTypes);
    rows = rows.filter((e) => set.has(e.entityType));
  }
  if (opts?.kinds?.length) {
    const set = new Set(opts.kinds);
    rows = rows.filter((e) => set.has(e.kind));
  }
  if (opts?.query && normalize(opts.query).length >= SEARCH_MIN_QUERY_LENGTH) {
    const hits = new Set(
      searchActivity(rows, opts.query).map((h) => h.id)
    );
    rows = rows.filter((e) => hits.has(e.id));
  }
  return rows
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, opts?.limit ?? SEARCH_RESULT_LIMIT_DEFAULT);
}

export function suggestQueryCompletions(
  index: SearchIndex,
  partial: string,
  limit = 8
): string[] {
  const q = normalize(partial);
  if (!q) return [];
  const pool = new Set<string>();
  for (const c of index.clients) {
    pool.add(c.displayName);
    if (c.company) pool.add(c.company);
  }
  for (const j of index.jobs) {
    pool.add(j.number);
    pool.add(j.title);
    j.tags.forEach((t) => pool.add(t));
  }
  for (const m of index.materials) {
    pool.add(m.sku);
    pool.add(m.name);
  }
  for (const i of index.invoices) pool.add(i.number);
  for (const qte of index.quotes) pool.add(qte.number);

  return [...pool]
    .filter((item) => normalize(item).includes(q))
    .sort((a, b) => {
      const an = normalize(a);
      const bn = normalize(b);
      const aStarts = an.startsWith(q) ? 0 : 1;
      const bStarts = bn.startsWith(q) ? 0 : 1;
      return aStarts - bStarts || a.length - b.length || a.localeCompare(b);
    })
    .slice(0, limit);
}

export function searchByNumber(
  index: SearchIndex,
  number: string
): SearchHit | null {
  const n = normalize(number);
  const job = index.jobs.find((j) => normalize(j.number) === n);
  if (job) {
    return {
      id: job.id,
      entityType: "job",
      title: `${job.number} · ${job.title}`,
      subtitle: job.status,
      score: 100,
      matchedFields: ["number"],
      status: job.status,
      hrefHint: `/jobs/${job.id}`,
      updatedAt: job.updatedAt,
    };
  }
  const invoice = index.invoices.find((i) => normalize(i.number) === n);
  if (invoice) {
    return {
      id: invoice.id,
      entityType: "invoice",
      title: `${invoice.number} · ${invoice.title}`,
      subtitle: invoice.status,
      score: 100,
      matchedFields: ["number"],
      status: invoice.status,
      hrefHint: `/invoices/${invoice.id}`,
      updatedAt: invoice.updatedAt,
    };
  }
  const quote = index.quotes.find((q) => normalize(q.number) === n);
  if (quote) {
    return {
      id: quote.id,
      entityType: "quote",
      title: `${quote.number} · ${quote.title}`,
      subtitle: quote.status,
      score: 100,
      matchedFields: ["number"],
      status: quote.status,
      hrefHint: `/quotes/${quote.id}`,
      updatedAt: quote.updatedAt,
    };
  }
  const material = index.materials.find((m) => normalize(m.sku) === n);
  if (material) {
    return {
      id: material.id,
      entityType: "material",
      title: `${material.sku} · ${material.name}`,
      subtitle: material.category,
      score: 100,
      matchedFields: ["sku"],
      status: material.isActive ? "active" : "inactive",
      hrefHint: `/materials/${material.id}`,
      updatedAt: material.updatedAt,
    };
  }
  return null;
}

export function groupHitsByType(
  hits: SearchHit[]
): Record<SearchEntityType, SearchHit[]> {
  const groups: Record<SearchEntityType, SearchHit[]> = {
    client: [],
    job: [],
    material: [],
    invoice: [],
    quote: [],
    activity: [],
  };
  for (const hit of hits) groups[hit.entityType].push(hit);
  return groups;
}

export function highlightMatch(text: string, query: string): string {
  const tokens = tokenize(query).filter((t) => t.length > 1);
  if (!tokens.length) return text;
  let result = text;
  for (const token of tokens) {
    const re = new RegExp(`(${escapeRegExp(token)})`, "ig");
    result = result.replace(re, "«$1»");
  }
  return result;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function emptySearchIndex(): SearchIndex {
  return {
    clients: [],
    jobs: [],
    materials: [],
    invoices: [],
    quotes: [],
    activity: [],
  };
}

export function buildSearchIndex(partial: Partial<SearchIndex>): SearchIndex {
  return {
    ...emptySearchIndex(),
    ...partial,
    activity: partial.activity ?? [],
  };
}
