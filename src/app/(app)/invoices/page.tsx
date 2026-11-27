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
import { InvoiceStatusBadge } from "@/components/craftline/status-badge";
import { MoneyText } from "@/components/craftline/money-text";
import { DueDateText } from "@/components/craftline/date-text";
import { Button } from "@/components/ui/button";
import { useAppStore } from "@/store/app-store";
import type { Invoice, InvoiceStatus } from "@/domain/types";
import { INVOICE_STATUS_ORDER, INVOICE_STATUS_LABELS } from "@/domain/labels";
import { invoiceTotals } from "@/services/costing";
import { amountDueCents } from "@/services/invoicing";
import { matchesQuery } from "@/hooks/use-filtered-list";

export default function InvoicesPage() {
  const { state } = useAppStore();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | InvoiceStatus>("all");
  const clients = useMemo(() => new Map(state.clients.map((c) => [c.id, c])), [state.clients]);
  const currency = state.settings.currency;

  const rows = useMemo(() => {
    return state.invoices
      .filter((i) => (status === "all" ? true : i.status === status))
      .filter((i) => matchesQuery(query, i.number, i.title, clients.get(i.clientId)?.displayName))
      .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
  }, [state.invoices, query, status, clients]);

  const columns: Column<Invoice>[] = [
    {
      key: "inv",
      header: "Invoice",
      cell: (i) => (
        <div>
          <div className="font-medium">{i.number} · {i.title}</div>
          <div className="text-xs text-muted-foreground">{clients.get(i.clientId)?.displayName}</div>
        </div>
      ),
    },
    { key: "status", header: "Status", cell: (i) => <InvoiceStatusBadge status={i.status} /> },
    {
      key: "total",
      header: "Total",
      cell: (i) => <MoneyText amountCents={invoiceTotals(i).totalCents} currency={currency} />,
    },
    {
      key: "dueAmt",
      header: "Balance",
      cell: (i) => <MoneyText amountCents={amountDueCents(i, state.payments)} currency={currency} />,
    },
    { key: "due", header: "Due", cell: (i) => <DueDateText value={i.dueAt} /> },
  ];

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Invoices"
        description="Bill clients for completed or deposit-backed work."
        actions={<Button asChild><Link href="/invoices/new"><Plus className="size-4" /> New invoice</Link></Button>}
      />
      <FilterBar>
        <SearchField value={query} onChange={setQuery} placeholder="Search invoices…" />
        <FilterChip active={status === "all"} onClick={() => setStatus("all")}>All</FilterChip>
        {INVOICE_STATUS_ORDER.map((s) => (
          <FilterChip key={s} active={status === s} onClick={() => setStatus(s)}>
            {INVOICE_STATUS_LABELS[s].label}
          </FilterChip>
        ))}
      </FilterBar>
      <DataTable
        columns={columns}
        rows={rows}
        onRowClick={(i) => router.push(`/invoices/${i.id}`)}
        empty={<EmptyState title="No invoices" description="Create an invoice when work is ready to bill." action={<Button asChild><Link href="/invoices/new">Create invoice</Link></Button>} />}
      />
    </div>
  );
}
