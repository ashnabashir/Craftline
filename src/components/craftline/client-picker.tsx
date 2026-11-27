"use client";

import type { Client } from "@/domain/types";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function ClientPicker({
  clients,
  value,
  onChange,
  placeholder = "Select client",
  allowEmpty,
  disabled,
}: {
  clients: Client[];
  value?: string;
  onChange: (clientId: string) => void;
  placeholder?: string;
  allowEmpty?: boolean;
  disabled?: boolean;
}) {
  const active = clients.filter((c) => c.isActive || c.id === value);

  return (
    <Select
      value={value ? value : allowEmpty ? "none" : undefined}
      onValueChange={(next) => onChange(next === "none" ? "" : next)}
      disabled={disabled || active.length === 0}
    >
      <SelectTrigger>
        <SelectValue placeholder={active.length ? placeholder : "No clients yet"} />
      </SelectTrigger>
      <SelectContent>
        {allowEmpty ? (
          <SelectItem value="none">None</SelectItem>
        ) : null}
        {active.map((client) => (
          <SelectItem key={client.id} value={client.id}>
            {client.displayName}
            {client.company ? ` · ${client.company}` : ""}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
