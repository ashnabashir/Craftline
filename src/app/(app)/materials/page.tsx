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
import { MoneyText } from "@/components/craftline/money-text";
import { StatusBadge } from "@/components/craftline/status-badge";
import { Button } from "@/components/ui/button";
import { useAppStore } from "@/store/app-store";
import type { Material, MaterialCategory } from "@/domain/types";
import { MATERIAL_CATEGORY_LABELS } from "@/domain/labels";
import { isLowStock } from "@/services/inventory";
import { matchesQuery } from "@/hooks/use-filtered-list";

export default function MaterialsPage() {
  const { state } = useAppStore();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"all" | MaterialCategory>("all");
  const [lowOnly, setLowOnly] = useState(false);
  const currency = state.settings.currency;

  const rows = useMemo(() => {
    return state.materials
      .filter((m) => m.isActive)
      .filter((m) => (category === "all" ? true : m.category === category))
      .filter((m) => (lowOnly ? isLowStock(m) : true))
      .filter((m) => matchesQuery(query, m.name, m.sku, m.description, m.location, m.species))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [state.materials, query, category, lowOnly]);

  const columns: Column<Material>[] = [
    {
      key: "name",
      header: "Material",
      cell: (m) => (
        <div>
          <div className="font-medium">{m.name}</div>
          <div className="text-xs text-muted-foreground">{m.sku} · {MATERIAL_CATEGORY_LABELS[m.category]}</div>
        </div>
      ),
    },
    {
      key: "stock",
      header: "On hand",
      cell: (m) => (
        <div className="tabular-nums">
          {m.onHand} {m.unit}
          {isLowStock(m) ? (
            <div><StatusBadge label="Low" tone="warning" /></div>
          ) : null}
        </div>
      ),
    },
    {
      key: "cost",
      header: "Unit cost",
      cell: (m) => <MoneyText amountCents={m.unitCostCents} currency={currency} />,
    },
    {
      key: "sell",
      header: "Sell",
      cell: (m) => <MoneyText amountCents={m.sellPriceCents} currency={currency} />,
    },
    {
      key: "loc",
      header: "Location",
      cell: (m) => <span className="text-sm text-muted-foreground">{m.location || "—"}</span>,
    },
  ];

  const categories = Object.keys(MATERIAL_CATEGORY_LABELS) as MaterialCategory[];

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Materials"
        description="Lumber, sheet goods, hardware, finishes, and consumables."
        actions={<Button asChild><Link href="/materials/new"><Plus className="size-4" /> New material</Link></Button>}
      />
      <FilterBar>
        <SearchField value={query} onChange={setQuery} placeholder="Search materials…" />
        <FilterChip active={!lowOnly && category === "all"} onClick={() => { setLowOnly(false); setCategory("all"); }}>All</FilterChip>
        <FilterChip active={lowOnly} onClick={() => setLowOnly(true)}>Low stock</FilterChip>
        {categories.slice(0, 6).map((c) => (
          <FilterChip key={c} active={category === c} onClick={() => { setCategory(c); setLowOnly(false); }}>
            {MATERIAL_CATEGORY_LABELS[c]}
          </FilterChip>
        ))}
      </FilterBar>
      <DataTable
        columns={columns}
        rows={rows}
        onRowClick={(m) => router.push(`/materials/${m.id}`)}
        empty={<EmptyState title="No materials" description="Seed data or add SKUs to stock the shop." action={<Button asChild><Link href="/materials/new">Add material</Link></Button>} />}
      />
    </div>
  );
}
