"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { JOB_STATUS_LABELS, JOB_STATUS_ORDER } from "@/domain/labels";
import type { JobStatus } from "@/domain/types";

export function JobStatusSelect({
  value,
  onChange,
  disabled,
}: {
  value: JobStatus;
  onChange: (status: JobStatus) => void;
  disabled?: boolean;
}) {
  return (
    <Select
      value={value}
      onValueChange={(v) => onChange(v as JobStatus)}
      disabled={disabled}
    >
      <SelectTrigger className="w-[180px]">
        <SelectValue placeholder="Status" />
      </SelectTrigger>
      <SelectContent>
        {JOB_STATUS_ORDER.map((status) => (
          <SelectItem key={status} value={status}>
            {JOB_STATUS_LABELS[status].label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
