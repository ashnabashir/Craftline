"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/layout/empty-state";
import { SearchField } from "@/components/craftline/search-field";
import { FilterBar, FilterChip } from "@/components/craftline/filter-bar";
import { MoneyText } from "@/components/craftline/money-text";
import { DateText } from "@/components/craftline/date-text";
import { StatStrip } from "@/components/layout/stat-strip";
import { SectionBlock } from "@/components/craftline/section-block";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAppStore } from "@/store/app-store";
import { EXPENSE_CATEGORY_LABELS } from "@/domain/labels";
import { newId } from "@/lib/ids";
import { nowISO, todayISO } from "@/lib/dates";
import { parseDollarsToCents, sumCents } from "@/lib/money";
import { matchesQuery } from "@/hooks/use-filtered-list";
import type { Expense, ExpenseCategory } from "@/domain/types";

export default function ExpensesPage() {
  const { state, saveExpense, deleteExpense, logActivity } = useAppStore();
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | ExpenseCategory>("all");
  const [category, setCategory] = useState<ExpenseCategory>("materials");
  const [vendor, setVendor] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [jobId, setJobId] = useState<string>("none");
  const [reimbursable, setReimbursable] = useState(false);
  const currency = state.settings.currency;

  const rows = useMemo(() => {
    return state.expenses
      .filter((e) => (categoryFilter === "all" ? true : e.category === categoryFilter))
      .filter((e) => matchesQuery(query, e.vendor, e.description, e.notes))
      .sort((a, b) => b.incurredAt.localeCompare(a.incurredAt));
  }, [state.expenses, query, categoryFilter]);

  const total = sumCents(rows.map((e) => e.amountCents));

  function addExpense(e: React.FormEvent) {
    e.preventDefault();
    const cents = parseDollarsToCents(amount);
    if (!vendor.trim() || cents === null) {
      toast.error("Vendor and amount are required");
      return;
    }
    const expense: Expense = {
      id: newId(),
      category,
      vendor: vendor.trim(),
      description: description.trim(),
      amountCents: cents,
      incurredAt: todayISO(),
      jobId: jobId === "none" ? undefined : jobId,
      reimbursable,
      notes: "",
      createdAt: nowISO(),
    };
    saveExpense(expense);
    logActivity({
      kind: "created",
      entityType: "expense",
      entityId: expense.id,
      summary: `Logged expense · ${expense.vendor}`,
    });
    setVendor("");
    setDescription("");
    setAmount("");
    toast.success("Expense saved");
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <PageHeader title="Expenses" description="Shop overhead, materials buys, and job-linked spend." />
      <StatStrip
        items={[
          { label: "Entries", value: rows.length },
          { label: "Total shown", value: <MoneyText amountCents={total} currency={currency} />, tone: "brass" },
          {
            label: "Reimbursable",
            value: (
              <MoneyText
                amountCents={sumCents(rows.filter((e) => e.reimbursable).map((e) => e.amountCents))}
                currency={currency}
              />
            ),
          },
        ]}
      />

      <div className="grid gap-8 lg:grid-cols-[1fr_1.3fr]">
        <SectionBlock title="Add expense">
          <form onSubmit={addExpense} className="space-y-3 rounded-lg border bg-card/70 p-4">
            <div className="space-y-1.5">
              <Label>Category</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as ExpenseCategory)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, label]) => (
                    <SelectItem key={k} value={k}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5"><Label>Vendor</Label><Input value={vendor} onChange={(e) => setVendor(e.target.value)} /></div>
            <div className="space-y-1.5"><Label>Amount ($)</Label><Input value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
            <div className="space-y-1.5"><Label>Description</Label><Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} /></div>
            <div className="space-y-1.5">
              <Label>Job (optional)</Label>
              <Select value={jobId} onValueChange={setJobId}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {state.jobs.map((j) => (
                    <SelectItem key={j.id} value={j.id}>{j.number} · {j.title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-3">
              <Switch checked={reimbursable} onCheckedChange={setReimbursable} id="reimb" />
              <Label htmlFor="reimb">Reimbursable</Label>
            </div>
            <Button type="submit">Save expense</Button>
          </form>
        </SectionBlock>

        <div>
          <FilterBar>
            <SearchField value={query} onChange={setQuery} placeholder="Search expenses…" />
            <FilterChip active={categoryFilter === "all"} onClick={() => setCategoryFilter("all")}>All</FilterChip>
            {(Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[]).slice(0, 5).map((c) => (
              <FilterChip key={c} active={categoryFilter === c} onClick={() => setCategoryFilter(c)}>
                {EXPENSE_CATEGORY_LABELS[c]}
              </FilterChip>
            ))}
          </FilterBar>
          {rows.length === 0 ? (
            <EmptyState title="No expenses" description="Track rent, tools, shipping, and materials buys." />
          ) : (
            <ul className="divide-y overflow-hidden rounded-lg border bg-card/60">
              {rows.slice(0, 50).map((exp) => (
                <li key={exp.id} className="list-row flex items-start justify-between gap-3 px-4 py-3">
                  <div>
                    <div className="text-sm font-medium">{exp.vendor} · {EXPENSE_CATEGORY_LABELS[exp.category]}</div>
                    <div className="text-xs text-muted-foreground">{exp.description || "No description"}</div>
                    <DateText value={exp.incurredAt} className="mt-1 block text-xs text-muted-foreground" />
                  </div>
                  <div className="text-right">
                    <MoneyText amountCents={exp.amountCents} currency={currency} />
                    <Button type="button" size="sm" variant="ghost" className="mt-1" onClick={() => { deleteExpense(exp.id); toast.success("Removed"); }}>
                      Remove
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
