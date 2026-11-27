"use client";

import type { Material } from "@/domain/types";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MATERIAL_CATEGORY_LABELS } from "@/domain/labels";

export function MaterialPicker({
  materials,
  value,
  onChange,
  placeholder = "Select material",
  disabled,
  activeOnly = true,
}: {
  materials: Material[];
  value?: string;
  onChange: (materialId: string) => void;
  placeholder?: string;
  disabled?: boolean;
  activeOnly?: boolean;
}) {
  const options = materials.filter((m) => (!activeOnly || m.isActive) || m.id === value);

  return (
    <Select
      value={value || undefined}
      onValueChange={onChange}
      disabled={disabled || options.length === 0}
    >
      <SelectTrigger>
        <SelectValue placeholder={options.length ? placeholder : "No materials"} />
      </SelectTrigger>
      <SelectContent>
        {options.map((material) => (
          <SelectItem key={material.id} value={material.id}>
            <span className="font-medium">{material.name}</span>
            <span className="text-muted-foreground">
              {" "}
              · {material.sku} · {MATERIAL_CATEGORY_LABELS[material.category]}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
