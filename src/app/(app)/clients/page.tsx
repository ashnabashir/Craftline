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
import { StatusBadge } from "@/components/craftline/status-badge";
import { MoneyText } from "@/components/craftline/money-text";
import { Button } from "@/components/ui/button";
import { useAppStore } from "@/store/app-store";
import type { Client } from "@/domain/types";
import { matchesQuery } from "@/hooks/use-filtered-list";

export default function ClientsPage() {
  const { state } = useAppStore();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [activeOnly, setActiveOnly] = useState(true);
  const currency = state.settings.currency;

  const rows = useMemo(() => {
    return state.clients
      .filter((c) => (!activeOnly || c.isActive))
      .filter((c) =>
        matchesQuery(query, c.displayName, c.company, c.email, c.phone, c.tags.join(" "))
      )
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  }, [state.clients, query, activeOnly]);

  const jobCount = (id: string) => state.jobs.filter((j) => j.clientId === id).length;

  const columns: Column<Client>[] = [
    {
      key: "name",
      header: "Client",
      cell: (c) => (
        <div>
          <div className="font-medium">{c.displayName}</div>
          <div className="text-xs text-muted-foreground">{c.company || c.email}</div>
        </div>
      ),
    },
    {
      key: "contact",
      header: "Contact",
      cell: (c) => (
        <div className="text-sm">
          <div>{c.email}</div>
          <div className="text-xs text-muted-foreground">{c.phone}</div>
        </div>
      ),
    },
    {
      key: "jobs",
      header: "Jobs",
      className: "w-20",
      cell: (c) => <span className="tabular-nums">{jobCount(c.id)}</span>,
    },
    {
      key: "credit",
      header: "Credit limit",
      cell: (c) => <MoneyText amountCents={c.creditLimitCents} currency={currency} />,
    },
    {
      key: "status",
      header: "Status",
      cell: (c) => (
        <StatusBadge label={c.isActive ? "Active" : "Inactive"} tone={c.isActive ? "success" : "neutral"} />
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Clients"
        description="Residential and commercial relationships for commissions, built-ins, and repair work."
        actions={
          <Button asChild>
            <Link href="/clients/new">
              <Plus className="size-4" />
              New client
            </Link>
          </Button>
        }
      />
      <FilterBar>
        <SearchField value={query} onChange={setQuery} placeholder="Search clients…" />
        <FilterChip active={activeOnly} onClick={() => setActiveOnly(true)}>
          Active
        </FilterChip>
        <FilterChip active={!activeOnly} onClick={() => setActiveOnly(false)}>
          All
        </FilterChip>
      </FilterBar>
      <DataTable
        columns={columns}
        rows={rows}
        onRowClick={(c) => router.push(`/clients/${c.id}`)}
        empty={
          <EmptyState
            title="No clients yet"
            description="Add your first client to start quoting and scheduling shop work."
            action={
              <Button asChild>
                <Link href="/clients/new">Create client</Link>
              </Button>
            }
          />
        }
      />
    </div>
  );
}
