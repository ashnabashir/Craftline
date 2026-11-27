"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/layout/empty-state";
import { SearchField } from "@/components/craftline/search-field";
import { FilterBar, FilterChip } from "@/components/craftline/filter-bar";
import { DataTable, type Column } from "@/components/craftline/data-table";
import { PoStatusBadge } from "@/components/craftline/status-badge";
import { MoneyText } from "@/components/craftline/money-text";
import { DateText } from "@/components/craftline/date-text";
import { useAppStore } from "@/store/app-store";
import type { PurchaseOrder } from "@/domain/types";
import { PO_STATUS_LABELS, PO_STATUS_ORDER } from "@/domain/labels";
import { sumCents } from "@/lib/money";
import { matchesQuery } from "@/hooks/use-filtered-list";

export default function PurchaseOrdersPage() {
  const { state } = useAppStore();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | PurchaseOrder["status"]>("all");
  const suppliers = useMemo(() => new Map(state.suppliers.map((s) => [s.id, s])), [state.suppliers]);
  const currency = state.settings.currency;

  const rows = useMemo(() => {
    return state.purchaseOrders
      .filter((p) => (status === "all" ? true : p.status === status))
      .filter((p) => matchesQuery(query, p.number, p.notes, suppliers.get(p.supplierId)?.name))
      .sort((a, b) => (b.orderedAt ?? b.createdAt).localeCompare(a.orderedAt ?? a.createdAt));
  }, [state.purchaseOrders, query, status, suppliers]);

  const columns: Column<PurchaseOrder>[] = [
    {
      key: "po",
      header: "Purchase order",
      cell: (p) => (
        <div>
          <div className="font-medium">{p.number}</div>
          <div className="text-xs text-muted-foreground">{suppliers.get(p.supplierId)?.name}</div>
        </div>
      ),
    },
    { key: "status", header: "Status", cell: (p) => <PoStatusBadge status={p.status} /> },
    {
      key: "total",
      header: "Total",
      cell: (p) => (
        <MoneyText
          amountCents={sumCents(p.lines.map((l) => Math.round(l.quantity * l.unitCostCents)))}
          currency={currency}
        />
      ),
    },
    { key: "ordered", header: "Ordered", cell: (p) => <DateText value={p.orderedAt} /> },
    { key: "expected", header: "Expected", cell: (p) => <DateText value={p.expectedAt} /> },
  ];

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Purchase orders" description="Reorder lumber, hardware, and finishes from suppliers." />
      <FilterBar>
        <SearchField value={query} onChange={setQuery} placeholder="Search POs…" />
        <FilterChip active={status === "all"} onClick={() => setStatus("all")}>All</FilterChip>
        {PO_STATUS_ORDER.map((s) => (
          <FilterChip key={s} active={status === s} onClick={() => setStatus(s)}>
            {PO_STATUS_LABELS[s].label}
          </FilterChip>
        ))}
      </FilterBar>
      <DataTable
        columns={columns}
        rows={rows}
        onRowClick={(p) => router.push(`/purchase-orders/${p.id}`)}
        empty={<EmptyState title="No purchase orders" description="Create POs from low-stock materials when seed data is loaded." />}
      />
    </div>
  );
}
