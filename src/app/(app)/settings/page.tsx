"use client";

import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { SectionBlock } from "@/components/craftline/section-block";
import { ConfirmDialog } from "@/components/craftline/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAppStore } from "@/store/app-store";
import { nowISO } from "@/lib/dates";
import { exportStateJson, importStateJson } from "@/lib/storage";
import { parseDollarsToCents, percentFromBps } from "@/lib/money";
import type { CurrencyCode } from "@/domain/types";

export default function SettingsPage() {
  const { state, updateSettings, resetToSeed } = useAppStore();
  const settings = state.settings;
  const [confirmReset, setConfirmReset] = useState(false);
  const [importText, setImportText] = useState("");

  function patch(partial: Partial<typeof settings>) {
    updateSettings({ ...settings, ...partial, updatedAt: nowISO() });
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <PageHeader
        title="Settings"
        description="Studio identity, tax, labor rates, and local workspace controls."
      />

      <SectionBlock title="Studio profile">
        <form
          className="space-y-4 rounded-lg border bg-card/70 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            toast.success("Settings saved");
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Studio name</Label>
              <Input value={settings.name} onChange={(e) => patch({ name: e.target.value })} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Tagline</Label>
              <Input value={settings.tagline} onChange={(e) => patch({ tagline: e.target.value })} />
            </div>
            <div className="space-y-1.5"><Label>Email</Label><Input value={settings.email} onChange={(e) => patch({ email: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Phone</Label><Input value={settings.phone} onChange={(e) => patch({ phone: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Website</Label><Input value={settings.website} onChange={(e) => patch({ website: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Logo initials</Label><Input value={settings.logoInitials} onChange={(e) => patch({ logoInitials: e.target.value.slice(0, 3) })} /></div>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">Shop address</legend>
            <Input value={settings.address.line1} onChange={(e) => patch({ address: { ...settings.address, line1: e.target.value } })} />
            <div className="grid gap-2 sm:grid-cols-3">
              <Input value={settings.address.city} onChange={(e) => patch({ address: { ...settings.address, city: e.target.value } })} placeholder="City" />
              <Input value={settings.address.region} onChange={(e) => patch({ address: { ...settings.address, region: e.target.value } })} placeholder="Region" />
              <Input value={settings.address.postalCode} onChange={(e) => patch({ address: { ...settings.address, postalCode: e.target.value } })} placeholder="Postal" />
            </div>
          </fieldset>
          <Button type="submit">Save profile</Button>
        </form>
      </SectionBlock>

      <SectionBlock title="Pricing defaults" description={`Tax currently ${percentFromBps(settings.taxRateBps)} · markup ${percentFromBps(settings.defaultMarkupBps)}`}>
        <div className="grid gap-4 rounded-lg border bg-card/70 p-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Currency</Label>
            <Select value={settings.currency} onValueChange={(v) => patch({ currency: v as CurrencyCode })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {(["USD", "EUR", "GBP", "CAD", "AUD"] as CurrencyCode[]).map((c) => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Default labor rate ($/hr)</Label>
            <Input
              defaultValue={(settings.defaultLaborRateCents / 100).toFixed(2)}
              key={settings.defaultLaborRateCents}
              onBlur={(e) => {
                const c = parseDollarsToCents(e.target.value);
                if (c !== null) patch({ defaultLaborRateCents: c });
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Tax rate (bps)</Label>
            <Input type="number" value={settings.taxRateBps} onChange={(e) => patch({ taxRateBps: Number(e.target.value) || 0 })} />
          </div>
          <div className="space-y-1.5">
            <Label>Default markup (bps)</Label>
            <Input type="number" value={settings.defaultMarkupBps} onChange={(e) => patch({ defaultMarkupBps: Number(e.target.value) || 0 })} />
          </div>
          <div className="space-y-1.5">
            <Label>Quote validity (days)</Label>
            <Input type="number" value={settings.quoteValidityDays} onChange={(e) => patch({ quoteValidityDays: Number(e.target.value) || 0 })} />
          </div>
          <div className="space-y-1.5">
            <Label>Invoice due (days)</Label>
            <Input type="number" value={settings.invoiceDueDays} onChange={(e) => patch({ invoiceDueDays: Number(e.target.value) || 0 })} />
          </div>
          <div className="space-y-1.5">
            <Label>Shop hours / day</Label>
            <Input type="number" value={settings.shopHoursPerDay} onChange={(e) => patch({ shopHoursPerDay: Number(e.target.value) || 0 })} />
          </div>
          <div className="space-y-1.5">
            <Label>Week starts on</Label>
            <Select
              value={String(settings.weekStartsOn)}
              onValueChange={(v) => patch({ weekStartsOn: Number(v) as 0 | 1 })}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="0">Sunday</SelectItem>
                <SelectItem value="1">Monday</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </SectionBlock>

      <SectionBlock title="Workspace data" description="Craftline stores sample workshop data in your browser localStorage. No secrets or real PII.">
        <div className="space-y-4 rounded-lg border bg-card/70 p-5">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                const json = exportStateJson(state);
                void navigator.clipboard.writeText(json);
                toast.success("Workspace JSON copied");
              }}
            >
              Export JSON
            </Button>
            <Button type="button" variant="destructive" onClick={() => setConfirmReset(true)}>
              Reset to seed data
            </Button>
          </div>
          <div className="space-y-1.5">
            <Label>Import JSON</Label>
            <Textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              rows={6}
              placeholder="Paste exported Craftline state…"
            />
            <Button
              type="button"
              onClick={() => {
                const result = importStateJson(importText);
                if (!result.ok) {
                  toast.error(result.error);
                  return;
                }
                toast.success("Imported — reload to hydrate");
                window.location.reload();
              }}
            >
              Import
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Counts · clients {state.clients.length} · jobs {state.jobs.length} · materials {state.materials.length} ·
            quotes {state.quotes.length} · invoices {state.invoices.length}
          </p>
        </div>
      </SectionBlock>

      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="Reset workspace to seed data?"
        description="This clears local edits and restores the sample workshop catalog."
        confirmLabel="Reset"
        tone="destructive"
        onConfirm={() => {
          resetToSeed();
          toast.success("Workspace reset");
        }}
      />
    </div>
  );
}
