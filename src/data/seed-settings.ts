import type { StudioSettings } from "@/domain/types";

/** Default studio profile for Craftline demo data. */
export const seedSettings: StudioSettings = {
  id: "settings-craftline",
  name: "Craftline Studio",
  tagline: "Custom furniture & cabinetry for thoughtful spaces",
  email: "hello@craftline.example",
  phone: "(503) 555-0142",
  website: "https://craftline.example",
  address: {
    line1: "1847 Riverfront Way",
    line2: "Suite B",
    city: "Portland",
    region: "OR",
    postalCode: "97214",
    country: "US",
  },
  currency: "USD",
  taxRateBps: 825,
  defaultLaborRateCents: 8500,
  defaultMarkupBps: 3500,
  quoteValidityDays: 30,
  invoiceDueDays: 21,
  shopHoursPerDay: 8,
  weekStartsOn: 1,
  logoInitials: "CL",
  createdAt: "2024-03-01T10:00:00.000Z",
  updatedAt: "2025-11-15T16:30:00.000Z",
};
