"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAppStore } from "@/store/app-store";
import { newId } from "@/lib/ids";
import { nowISO } from "@/lib/dates";
import { parseDollarsToCents } from "@/lib/money";
import { requireEmail, requireNonEmpty } from "@/lib/validators";
import type { Address, Client } from "@/domain/types";

const emptyAddress = (): Address => ({
  line1: "",
  city: "",
  region: "",
  postalCode: "",
  country: "US",
});

export default function NewClientPage() {
  const { saveClient, logActivity, state } = useAppStore();
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [preferredContact, setPreferredContact] = useState<"email" | "phone" | "either">("email");
  const [creditLimit, setCreditLimit] = useState("5000");
  const [tags, setTags] = useState("residential");
  const [billing, setBilling] = useState<Address>(emptyAddress());
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const err =
      requireNonEmpty(displayName, "Name") ||
      requireEmail(email) ||
      requireNonEmpty(phone, "Phone") ||
      requireNonEmpty(billing.line1, "Street") ||
      requireNonEmpty(billing.city, "City");
    if (err) {
      setError(err);
      return;
    }
    const cents = parseDollarsToCents(creditLimit) ?? 0;
    const stamp = nowISO();
    const client: Client = {
      id: newId(),
      displayName: displayName.trim(),
      company: company.trim() || undefined,
      email: email.trim(),
      phone: phone.trim(),
      billingAddress: billing,
      notes: notes.trim(),
      tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
      preferredContact,
      creditLimitCents: cents,
      isActive: true,
      createdAt: stamp,
      updatedAt: stamp,
    };
    saveClient(client);
    logActivity({
      kind: "created",
      entityType: "client",
      entityId: client.id,
      summary: `Created client ${client.displayName}`,
    });
    toast.success(`Client ${client.displayName} saved`);
    router.push(`/clients/${client.id}`);
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="New client"
        description={`Add a contact for ${state.settings.name}. Sample data only — no real PII.`}
        breadcrumb={<Link href="/clients">Clients</Link>}
      />
      <form onSubmit={submit} className="space-y-6 rounded-lg border border-border/80 bg-card/70 p-5">
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="displayName">Display name</Label>
            <Input id="displayName" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="company">Company</Label>
            <Input id="company" value={company} onChange={(e) => setCompany(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Preferred contact</Label>
            <Select value={preferredContact} onValueChange={(v) => setPreferredContact(v as typeof preferredContact)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="email">Email</SelectItem>
                <SelectItem value="phone">Phone</SelectItem>
                <SelectItem value="either">Either</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="phone">Phone</Label>
            <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="credit">Credit limit ($)</Label>
            <Input id="credit" value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tags">Tags (comma separated)</Label>
            <Input id="tags" value={tags} onChange={(e) => setTags(e.target.value)} />
          </div>
        </div>
        <fieldset className="space-y-3">
          <legend className="font-display text-sm font-semibold">Billing address</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Street</Label>
              <Input value={billing.line1} onChange={(e) => setBilling({ ...billing, line1: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>City</Label>
              <Input value={billing.city} onChange={(e) => setBilling({ ...billing, city: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Region</Label>
              <Input value={billing.region} onChange={(e) => setBilling({ ...billing, region: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Postal code</Label>
              <Input value={billing.postalCode} onChange={(e) => setBilling({ ...billing, postalCode: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Country</Label>
              <Input value={billing.country} onChange={(e) => setBilling({ ...billing, country: e.target.value })} />
            </div>
          </div>
        </fieldset>
        <div className="space-y-1.5">
          <Label htmlFor="notes">Notes</Label>
          <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} />
        </div>
        <div className="flex gap-2">
          <Button type="submit">Save client</Button>
          <Button type="button" variant="outline" asChild>
            <Link href="/clients">Cancel</Link>
          </Button>
        </div>
      </form>
    </div>
  );
}
