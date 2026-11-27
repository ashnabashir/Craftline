"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/layout/empty-state";
import { SearchField } from "@/components/craftline/search-field";
import { FilterBar, FilterChip } from "@/components/craftline/filter-bar";
import { DataTable, type Column } from "@/components/craftline/data-table";
import { QuoteStatusBadge } from "@/components/craftline/status-badge";
import { MoneyText } from "@/components/craftline/money-text";
import { DateText } from "@/components/craftline/date-text";
import { Button } from "@/components/ui/button";
import { useAppStore } from "@/store/app-store";
import type { Quote, QuoteStatus } from "@/domain/types";
import { QUOTE_STATUS_ORDER, QUOTE_STATUS_LABELS } from "@/domain/labels";
import { quoteTotals } from "@/services/costing";
import { matchesQuery } from "@/hooks/use-filtered-list";

export default function QuotesPage() {
  const { state } = useAppStore();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | QuoteStatus>("all");
  const clients = useMemo(() => new Map(state.clients.map((c) => [c.id, c])), [state.clients]);
  const currency = state.settings.currency;

  const rows = useMemo(() => {
    return state.quotes
      .filter((q) => (status === "all" ? true : q.status === status))
      .filter((q) => matchesQuery(query, q.number, q.title, clients.get(q.clientId)?.displayName))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [state.quotes, query, status, clients]);

  const columns: Column<Quote>[] = [
    {
      key: "quote",
      header: "Quote",
      cell: (q) => (
        <div>
          <div className="font-medium">{q.number} · {q.title}</div>
          <div className="text-xs text-muted-foreground">{clients.get(q.clientId)?.displayName}</div>
        </div>
      ),
    },
    { key: "status", header: "Status", cell: (q) => <QuoteStatusBadge status={q.status} /> },
    {
      key: "total",
      header: "Total",
      cell: (q) => <MoneyText amountCents={quoteTotals(q).totalCents} currency={currency} />,
    },
    { key: "valid", header: "Valid until", cell: (q) => <DateText value={q.validUntil} /> },
  ];

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Quotes"
        description="Price packages for custom work before production starts."
        actions={<Button asChild><Link href="/quotes/new"><Plus className="size-4" /> New quote</Link></Button>}
      />
      <FilterBar>
        <SearchField value={query} onChange={setQuery} placeholder="Search quotes…" />
        <FilterChip active={status === "all"} onClick={() => setStatus("all")}>All</FilterChip>
        {QUOTE_STATUS_ORDER.map((s) => (
          <FilterChip key={s} active={status === s} onClick={() => setStatus(s)}>
            {QUOTE_STATUS_LABELS[s].label}
          </FilterChip>
        ))}
      </FilterBar>
      <DataTable
        columns={columns}
        rows={rows}
        onRowClick={(q) => router.push(`/quotes/${q.id}`)}
        empty={<EmptyState title="No quotes" description="Draft a quote to send pricing to a client." action={<Button asChild><Link href="/quotes/new">Create quote</Link></Button>} />}
      />
    </div>
  );
}
