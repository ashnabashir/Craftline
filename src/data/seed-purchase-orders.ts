import type { PurchaseOrder, PurchaseOrderLine } from "@/domain/types";
import { seedAnchorISO } from "@/data/seed-anchor";

function poLine(
  poIndex: number,
  lineIndex: number,
  materialId: string,
  quantity: number,
  unitCostCents: number
): PurchaseOrderLine {
  return {
    id: `po-${String(poIndex).padStart(2, "0")}-line-${lineIndex}`,
    materialId,
    quantity,
    unitCostCents,
  };
}

function tsFrom(anchor: string, days: number, hour = 11): string {
  const d = new Date(anchor);
  d.setUTCDate(d.getUTCDate() + days);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
}

function dateFrom(anchor: string, days: number): string {
  return tsFrom(anchor, days).slice(0, 10);
}

const ANCHOR = seedAnchorISO();

export const seedPurchaseOrders: PurchaseOrder[] = [
  {
    id: "po-01",
    number: "PO-2025-0001",
    supplierId: "sup-01",
    status: "received",
    lines: [
      poLine(1, 1, "mat-walnut-4q", 80, 890),
      poLine(1, 2, "mat-cherry-4q", 40, 540),
    ],
    orderedAt: dateFrom(ANCHOR, -60),
    expectedAt: dateFrom(ANCHOR, -50),
    receivedAt: dateFrom(ANCHOR, -52),
    notes: "Monthly hardwood restock",
    createdAt: tsFrom(ANCHOR, -62),
    updatedAt: tsFrom(ANCHOR, -52),
  },
  {
    id: "po-02",
    number: "PO-2025-0002",
    supplierId: "sup-02",
    status: "received",
    lines: [
      poLine(2, 1, "mat-ply-birch-18", 15, 6800),
      poLine(2, 2, "mat-ply-oak-3-4", 8, 9200),
    ],
    orderedAt: dateFrom(ANCHOR, -55),
    expectedAt: dateFrom(ANCHOR, -45),
    receivedAt: dateFrom(ANCHOR, -47),
    notes: "Sheet goods for kitchen run",
    createdAt: tsFrom(ANCHOR, -57),
    updatedAt: tsFrom(ANCHOR, -47),
  },
  {
    id: "po-03",
    number: "PO-2025-0003",
    supplierId: "sup-03",
    status: "ordered",
    lines: [
      poLine(3, 1, "mat-hinge-blum-110", 100, 320),
      poLine(3, 2, "mat-slide-tandem-21", 40, 1500),
      poLine(3, 3, "mat-pull-bar-6", 60, 650),
    ],
    orderedAt: dateFrom(ANCHOR, -50),
    expectedAt: dateFrom(ANCHOR, -40),
    notes: "Hardware for hotel nightstand run",
    createdAt: tsFrom(ANCHOR, -52),
    updatedAt: tsFrom(ANCHOR, -47),
  },
  {
    id: "po-04",
    number: "PO-2025-0004",
    supplierId: "sup-04",
    status: "partial",
    lines: [
      poLine(4, 1, "mat-fin-wb-satin", 6, 4500),
      poLine(4, 2, "mat-fin-walnut-stain", 4, 2900),
    ],
    orderedAt: dateFrom(ANCHOR, -45),
    expectedAt: dateFrom(ANCHOR, -35),
    notes: "Finish room restock",
    createdAt: tsFrom(ANCHOR, -47),
    updatedAt: tsFrom(ANCHOR, -42),
  },
  {
    id: "po-05",
    number: "PO-2025-0005",
    supplierId: "sup-05",
    status: "received",
    lines: [
      poLine(5, 1, "mat-adh-titebond-iii", 4, 3200),
    ],
    orderedAt: dateFrom(ANCHOR, -40),
    expectedAt: dateFrom(ANCHOR, -30),
    receivedAt: dateFrom(ANCHOR, -32),
    notes: "Glue order",
    createdAt: tsFrom(ANCHOR, -42),
    updatedAt: tsFrom(ANCHOR, -32),
  },
  {
    id: "po-06",
    number: "PO-2025-0006",
    supplierId: "sup-10",
    status: "ordered",
    lines: [
      poLine(6, 1, "mat-cedar-1x6", 120, 420),
      poLine(6, 2, "mat-df-vg", 80, 380),
    ],
    orderedAt: dateFrom(ANCHOR, -35),
    expectedAt: dateFrom(ANCHOR, -25),
    notes: "Softwood yard pull",
    createdAt: tsFrom(ANCHOR, -37),
    updatedAt: tsFrom(ANCHOR, -32),
  },
  {
    id: "po-07",
    number: "PO-2025-0007",
    supplierId: "sup-06",
    status: "draft",
    lines: [
      poLine(7, 1, "mat-uph-linen-nat", 30, 2800),
      poLine(7, 2, "mat-uph-foam-2", 100, 350),
    ],
    notes: "Upholstery for entry benches",
    createdAt: tsFrom(ANCHOR, -32),
    updatedAt: tsFrom(ANCHOR, -27),
  },
  {
    id: "po-08",
    number: "PO-2025-0008",
    supplierId: "sup-07",
    status: "received",
    lines: [
      poLine(8, 1, "mat-mtl-bracket-l", 50, 850),
      poLine(8, 2, "mat-mtl-tube-1", 40, 320),
    ],
    orderedAt: dateFrom(ANCHOR, -25),
    expectedAt: dateFrom(ANCHOR, -15),
    receivedAt: dateFrom(ANCHOR, -17),
    notes: "Metal brackets & tube",
    createdAt: tsFrom(ANCHOR, -27),
    updatedAt: tsFrom(ANCHOR, -17),
  },
  {
    id: "po-09",
    number: "PO-2025-0009",
    supplierId: "sup-08",
    status: "ordered",
    lines: [
      poLine(9, 1, "mat-gls-clear-1-4", 40, 1200),
      poLine(9, 2, "mat-gls-reeded", 20, 2400),
    ],
    orderedAt: dateFrom(ANCHOR, -20),
    expectedAt: dateFrom(ANCHOR, -10),
    notes: "Glass for media console & cabinets",
    createdAt: tsFrom(ANCHOR, -22),
    updatedAt: tsFrom(ANCHOR, -17),
  },
  {
    id: "po-10",
    number: "PO-2025-0010",
    supplierId: "sup-09",
    status: "received",
    lines: [
      poLine(10, 1, "mat-pkg-blanket", 10, 2200),
      poLine(10, 2, "mat-pkg-wrap", 4, 2400),
    ],
    orderedAt: dateFrom(ANCHOR, -15),
    expectedAt: dateFrom(ANCHOR, -5),
    receivedAt: dateFrom(ANCHOR, -7),
    notes: "Delivery packaging",
    createdAt: tsFrom(ANCHOR, -17),
    updatedAt: tsFrom(ANCHOR, -7),
  },
  {
    id: "po-11",
    number: "PO-2025-0011",
    supplierId: "sup-12",
    status: "cancelled",
    lines: [
      poLine(11, 1, "mat-sapele-ribbon", 50, 680),
    ],
    orderedAt: dateFrom(ANCHOR, -10),
    notes: "Cancelled — client changed species",
    createdAt: tsFrom(ANCHOR, -12),
    updatedAt: tsFrom(ANCHOR, -7),
  },
  {
    id: "po-12",
    number: "PO-2025-0012",
    supplierId: "sup-01",
    status: "ordered",
    lines: [
      poLine(12, 1, "mat-woak-qtr", 60, 720),
      poLine(12, 2, "mat-maple-8q", 30, 610),
    ],
    orderedAt: dateFrom(ANCHOR, -5),
    expectedAt: dateFrom(ANCHOR, 5),
    notes: "Oak & maple for Q1 backlog",
    createdAt: tsFrom(ANCHOR, -7),
    updatedAt: tsFrom(ANCHOR, -2),
  },
  {
    id: "po-13",
    number: "PO-2025-0013",
    supplierId: "sup-11",
    status: "partial",
    lines: [
      poLine(13, 1, "mat-abr-180", 10, 1800),
      poLine(13, 2, "mat-abr-220", 10, 1800),
    ],
    orderedAt: dateFrom(ANCHOR, 0),
    expectedAt: dateFrom(ANCHOR, 10),
    notes: "Sanding disks",
    createdAt: tsFrom(ANCHOR, -2),
    updatedAt: tsFrom(ANCHOR, 3),
  },
  {
    id: "po-14",
    number: "PO-2025-0014",
    supplierId: "sup-15",
    status: "draft",
    lines: [
      poLine(14, 1, "mat-con-gloves", 8, 1400),
      poLine(14, 2, "mat-con-rags", 6, 1800),
    ],
    notes: "Shop consumables",
    createdAt: tsFrom(ANCHOR, 3),
    updatedAt: tsFrom(ANCHOR, 8),
  },
];
