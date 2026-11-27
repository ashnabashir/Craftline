import { z } from "zod";

export const addressSchema = z.object({
  line1: z.string().min(1, "Street is required"),
  line2: z.string().optional(),
  city: z.string().min(1, "City is required"),
  region: z.string().min(1, "Region is required"),
  postalCode: z.string().min(1, "Postal code is required"),
  country: z.string().min(1, "Country is required"),
});

export const clientFormSchema = z.object({
  displayName: z.string().min(2, "Name is required"),
  company: z.string().optional(),
  email: z.string().email("Valid email required"),
  phone: z.string().min(7, "Phone is required"),
  notes: z.string().optional(),
  preferredContact: z.enum(["email", "phone", "either"]),
  creditLimitCents: z.number().min(0),
  isActive: z.boolean(),
  tags: z.array(z.string()),
  billingAddress: addressSchema,
});

export const jobFormSchema = z.object({
  title: z.string().min(2, "Title is required"),
  clientId: z.string().min(1, "Client is required"),
  description: z.string().optional(),
  dueDate: z.string().min(1, "Due date is required"),
  priority: z.union([
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
  ]),
  estimatedHours: z.number().min(0),
  laborRateCents: z.number().min(0),
  markupBps: z.number().min(0),
  location: z.string().optional(),
  tags: z.array(z.string()),
});

export const materialFormSchema = z.object({
  sku: z.string().min(1, "SKU is required"),
  name: z.string().min(2, "Name is required"),
  description: z.string().optional(),
  category: z.string().min(1),
  unit: z.string().min(1),
  unitCostCents: z.number().min(0),
  sellPriceCents: z.number().min(0),
  reorderPoint: z.number().min(0),
  reorderQty: z.number().min(0),
  onHand: z.number().min(0),
  location: z.string().optional(),
  isActive: z.boolean(),
});

export const quoteFormSchema = z.object({
  clientId: z.string().min(1, "Client is required"),
  title: z.string().min(2, "Title is required"),
  validUntil: z.string().min(1),
  taxRateBps: z.number().min(0),
  discountBps: z.number().min(0),
});

export const invoiceFormSchema = z.object({
  clientId: z.string().min(1, "Client is required"),
  title: z.string().min(2, "Title is required"),
  issuedAt: z.string().min(1),
  dueAt: z.string().min(1),
  taxRateBps: z.number().min(0),
});

export function firstZodError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Invalid form";
}

export function requireNonEmpty(value: string, label: string): string | null {
  if (!value.trim()) return `${label} is required`;
  return null;
}

export function requireEmail(value: string): string | null {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return "Enter a valid email";
  return null;
}

export function requirePositiveNumber(value: number, label: string): string | null {
  if (!Number.isFinite(value) || value < 0) return `${label} must be zero or greater`;
  return null;
}
