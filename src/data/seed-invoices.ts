import type { Invoice, InvoiceLine, InvoiceStatus, Payment } from "@/domain/types";
import { seedAnchorISO } from "@/data/seed-anchor";

function iLine(
  invIndex: number,
  lineIndex: number,
  description: string,
  quantity: number,
  unitPriceCents: number,
  kind: InvoiceLine["kind"]
): InvoiceLine {
  return {
    id: `inv-${String(invIndex).padStart(2, "0")}-line-${lineIndex}`,
    description,
    quantity,
    unitPriceCents,
    kind,
  };
}

function dateFrom(anchor: string, days: number): string {
  const d = new Date(anchor);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function tsFrom(anchor: string, days: number, hour = 12): string {
  const d = new Date(anchor);
  d.setUTCDate(d.getUTCDate() + days);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
}

const ANCHOR = seedAnchorISO();

const invoiceMeta: Array<{
  status: InvoiceStatus;
  title: string;
  clientN: number;
  jobN?: number;
  quoteN?: number;
  offset: number;
}> = [
  { status: "paid", title: "Dining Table Final", clientN: 1, jobN: 1, quoteN: 1, offset: -80 },
  { status: "paid", title: "Kitchen Run Progress", clientN: 2, jobN: 2, quoteN: 2, offset: -76 },
  { status: "paid", title: "Library Wall Final", clientN: 3, jobN: 3, quoteN: 3, offset: -72 },
  { status: "partial", title: "Island Top Final", clientN: 4, jobN: 4, quoteN: 4, offset: -68 },
  { status: "sent", title: "Media Console Deposit", clientN: 5, jobN: 5, quoteN: 5, offset: -64 },
  { status: "overdue", title: "Sauna Bench Final", clientN: 6, jobN: 6, quoteN: 6, offset: -60 },
  { status: "paid", title: "Shelving Final", clientN: 7, jobN: 7, quoteN: 7, offset: -56 },
  { status: "paid", title: "Nightstands Final", clientN: 8, jobN: 8, quoteN: 8, offset: -52 },
  { status: "sent", title: "Entry Bench Final", clientN: 9, jobN: 9, quoteN: 9, offset: -48 },
  { status: "draft", title: "Vanity Progress", clientN: 10, jobN: 10, quoteN: 10, offset: -44 },
  { status: "paid", title: "Conference Table Final", clientN: 11, jobN: 11, quoteN: 11, offset: -40 },
  { status: "partial", title: "Bar Front Progress", clientN: 12, jobN: 12, quoteN: 12, offset: -36 },
  { status: "paid", title: "Bunk Beds Final", clientN: 13, jobN: 13, quoteN: 13, offset: -32 },
  { status: "void", title: "Shelving Units Final", clientN: 14, jobN: 14, quoteN: 14, offset: -28 },
  { status: "sent", title: "Reception Desk Final", clientN: 15, jobN: 15, quoteN: 15, offset: -24 },
  { status: "paid", title: "Armoire Final", clientN: 16, jobN: 16, quoteN: 16, offset: -20 },
  { status: "overdue", title: "Outdoor Set Deposit", clientN: 17, jobN: 17, quoteN: 17, offset: -16 },
  { status: "paid", title: "Wine Lattice Final", clientN: 18, jobN: 18, quoteN: 18, offset: -12 },
  { status: "paid", title: "Floating Vanity Final", clientN: 19, jobN: 19, quoteN: 19, offset: -8 },
  { status: "sent", title: "Piano Bench Final", clientN: 20, jobN: 20, quoteN: 20, offset: -4 },
  { status: "paid", title: "Display Fixtures Final", clientN: 21, jobN: 21, quoteN: 21, offset: 0 },
  { status: "partial", title: "Mudroom Progress", clientN: 22, jobN: 22, quoteN: 22, offset: 4 },
  { status: "paid", title: "Console Final", clientN: 23, jobN: 23, quoteN: 23, offset: 8 },
  { status: "sent", title: "Hood Mantle Final", clientN: 24, jobN: 24, quoteN: 24, offset: 12 },
  { status: "paid", title: "Closet System Final", clientN: 25, jobN: 25, quoteN: 25, offset: 16 },
  { status: "draft", title: "Banquette Deposit", clientN: 26, jobN: undefined, quoteN: undefined, offset: 20 },
  { status: "overdue", title: "Writing Desk Final", clientN: 27, jobN: undefined, quoteN: undefined, offset: 24 },
  { status: "paid", title: "Handrail Progress", clientN: 28, jobN: undefined, quoteN: undefined, offset: 28 },
];

export const seedInvoices: Invoice[] = invoiceMeta.map((meta, idx) => {
  const n = idx + 1;
  const id = `inv-${String(n).padStart(2, "0")}`;
  const clientId = `client-${String(meta.clientN).padStart(2, "0")}`;
  const laborHours = 10 + (n % 12);
  const laborRate = 8500 + (n % 4) * 500;
  const materialTotal = 55000 + n * 2700;
  const issuedAt = dateFrom(ANCHOR, meta.offset);
  const dueAt = dateFrom(ANCHOR, meta.offset + 21);
  const lines: InvoiceLine[] = [
    iLine(n, 1, "Fabrication & finishing labor", laborHours, laborRate, "labor"),
    iLine(n, 2, "Materials & hardware", 1, materialTotal, "material"),
  ];
  if (n % 3 === 0) {
    lines.push(iLine(n, 3, "Delivery", 1, 25000 + n * 200, "other"));
  }
  if (meta.status === "partial") {
    lines.unshift(iLine(n, 0, "Deposit received (applied)", 1, -(Math.round((laborHours * laborRate + materialTotal) * 0.3)), "deposit"));
  }
  const invoice: Invoice = {
    id,
    number: `INV-2025-${String(n).padStart(4, "0")}`,
    clientId,
    jobId: meta.jobN ? `job-${String(meta.jobN).padStart(2, "0")}` : undefined,
    quoteId: meta.quoteN ? `quote-${String(meta.quoteN).padStart(2, "0")}` : undefined,
    status: meta.status,
    title: meta.title,
    lines,
    taxRateBps: 0,
    issuedAt,
    dueAt,
    paidAt: meta.status === "paid" ? tsFrom(ANCHOR, meta.offset + 10, 14) : undefined,
    notes: n % 5 === 0 ? "Wire transfer preferred." : "Thank you for your business.",
    createdAt: tsFrom(ANCHOR, meta.offset - 1, 9),
    updatedAt: tsFrom(ANCHOR, meta.offset + (meta.status === "paid" ? 10 : 2), 16),
  };
  return invoice;
});

const methods: Payment["method"][] = ["card", "bank", "check", "cash", "other"];

/** Payments applied to invoices (paid / partial). */
export const seedPayments: Payment[] = [];

for (const inv of seedInvoices) {
  if (inv.status !== "paid" && inv.status !== "partial") continue;
  const subtotal = inv.lines.reduce((s, l) => s + l.quantity * l.unitPriceCents, 0);
  const payCount = inv.status === "partial" ? 1 : 1 + (parseInt(inv.id.slice(-2), 10) % 2);
  let remaining = Math.max(subtotal, 1000);
  for (let p = 0; p < payCount; p++) {
    const amount =
      inv.status === "partial"
        ? Math.round(subtotal * 0.4)
        : p === payCount - 1
          ? remaining
          : Math.round(subtotal / payCount);
    remaining -= amount;
    const n = seedPayments.length + 1;
    seedPayments.push({
      id: `pay-${String(n).padStart(2, "0")}`,
      invoiceId: inv.id,
      clientId: inv.clientId,
      amountCents: Math.abs(amount),
      method: methods[n % methods.length],
      receivedAt: inv.paidAt ?? tsFrom(ANCHOR, -30 + n, 13),
      reference: `REF-${2025000 + n}`,
      notes: p === 0 ? "Primary payment" : "Balance payment",
      createdAt: inv.paidAt ?? tsFrom(ANCHOR, -30 + n, 13),
    });
  }
}
