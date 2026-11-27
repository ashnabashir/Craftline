"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/layout/empty-state";
import { SearchField } from "@/components/craftline/search-field";
import { FilterBar, FilterChip } from "@/components/craftline/filter-bar";
import { DataTable, type Column } from "@/components/craftline/data-table";
import { StatusBadge } from "@/components/craftline/status-badge";
import { useAppStore } from "@/store/app-store";
import type { Supplier } from "@/domain/types";
import { MATERIAL_CATEGORY_LABELS } from "@/domain/labels";
import { matchesQuery } from "@/hooks/use-filtered-list";

export default function SuppliersPage() {
  const { state } = useAppStore();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [activeOnly, setActiveOnly] = useState(true);

  const rows = useMemo(() => {
    return state.suppliers
      .filter((s) => (!activeOnly || s.isActive))
      .filter((s) => matchesQuery(query, s.name, s.contactName, s.email, s.phone, s.notes))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [state.suppliers, query, activeOnly]);

  const columns: Column<Supplier>[] = [
    {
      key: "name",
      header: "Supplier",
      cell: (s) => (
        <div>
          <div className="font-medium">{s.name}</div>
          <div className="text-xs text-muted-foreground">{s.contactName}</div>
        </div>
      ),
    },
    {
      key: "contact",
      header: "Contact",
      cell: (s) => (
        <div className="text-sm">
          <div>{s.email}</div>
          <div className="text-xs text-muted-foreground">{s.phone}</div>
        </div>
      ),
    },
    {
      key: "lead",
      header: "Lead time",
      cell: (s) => <span className="tabular-nums">{s.leadTimeDays}d</span>,
    },
    {
      key: "cats",
      header: "Categories",
      cell: (s) => (
        <span className="text-xs text-muted-foreground">
          {s.categories.slice(0, 3).map((c) => MATERIAL_CATEGORY_LABELS[c]).join(", ") || "—"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (s) => (
        <StatusBadge label={s.isActive ? "Active" : "Inactive"} tone={s.isActive ? "success" : "neutral"} />
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Suppliers"
        description="Mills, yards, hardware houses, and finish vendors."
      />
      <FilterBar>
        <SearchField value={query} onChange={setQuery} placeholder="Search suppliers…" />
        <FilterChip active={activeOnly} onClick={() => setActiveOnly(true)}>Active</FilterChip>
        <FilterChip active={!activeOnly} onClick={() => setActiveOnly(false)}>All</FilterChip>
      </FilterBar>
      <DataTable
        columns={columns}
        rows={rows}
        onRowClick={(s) => router.push(`/suppliers/${s.id}`)}
        empty={<EmptyState title="No suppliers" description="Seed data will populate vendor contacts." />}
      />
    </div>
  );
}
