"use client";

import type { Address } from "@/domain/types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AddressFields({
  value,
  onChange,
  legend = "Address",
}: {
  value: Address;
  onChange: (next: Address) => void;
  legend?: string;
}) {
  return (
    <fieldset className="space-y-3">
      <legend className="font-display text-sm font-semibold">{legend}</legend>
      <div className="space-y-1.5">
        <Label>Street</Label>
        <Input
          value={value.line1}
          onChange={(e) => onChange({ ...value, line1: e.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label>Line 2</Label>
        <Input
          value={value.line2 ?? ""}
          onChange={(e) =>
            onChange({ ...value, line2: e.target.value || undefined })
          }
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>City</Label>
          <Input
            value={value.city}
            onChange={(e) => onChange({ ...value, city: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Region</Label>
          <Input
            value={value.region}
            onChange={(e) => onChange({ ...value, region: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Postal code</Label>
          <Input
            value={value.postalCode}
            onChange={(e) => onChange({ ...value, postalCode: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Country</Label>
          <Input
            value={value.country}
            onChange={(e) => onChange({ ...value, country: e.target.value })}
          />
        </div>
      </div>
    </fieldset>
  );
}

export function formatAddress(address: Address): string {
  const parts = [
    address.line1,
    address.line2,
    [address.city, address.region, address.postalCode].filter(Boolean).join(", "),
    address.country,
  ].filter(Boolean);
  return parts.join(" · ");
}
