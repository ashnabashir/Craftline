import type { BomLine, Job, JobStage, JobStatus } from "@/domain/types";
import { materialById } from "@/data/seed-materials";
import { seedAnchorISO } from "@/data/seed-anchor";

const STAGE_TEMPLATES: Array<Array<[string, number]>> = [
  [
    ["Design & Shop Drawings", 8],
    ["Material Prep", 6],
    ["Primary Construction", 24],
    ["Sanding", 8],
    ["Finishing", 12],
    ["Hardware & Assembly", 6],
    ["QA & Delivery Prep", 4],
  ],
  [
    ["Measure & Templates", 4],
    ["Case Construction", 20],
    ["Door/Drawer Fit", 12],
    ["Finish", 10],
    ["Install", 8],
  ],
  [
    ["Rough Mill", 6],
    ["Joinery", 16],
    ["Assembly", 10],
    ["Finish", 8],
    ["Pack", 2],
  ],
];

function stage(
  jobIndex: number,
  sortOrder: number,
  name: string,
  estimatedHours: number,
  status: JobStage["status"],
  actualHours = 0,
  notes = ""
): JobStage {
  return {
    id: `job-${String(jobIndex).padStart(2, "0")}-stage-${sortOrder}`,
    name,
    sortOrder,
    estimatedHours,
    actualHours,
    status,
    notes,
  };
}

function bomLine(
  jobIndex: number,
  lineIndex: number,
  materialId: string,
  quantity: number,
  wasteFactorBps: number,
  notes: string
): BomLine {
  const mat = materialById(materialId);
  return {
    id: `job-${String(jobIndex).padStart(2, "0")}-bom-${lineIndex}`,
    materialId,
    quantity,
    wasteFactorBps,
    notes,
    unitCostSnapshotCents: mat?.unitCostCents ?? 0,
  };
}

function stagesFor(jobIndex: number, status: JobStatus): JobStage[] {
  const tpl = STAGE_TEMPLATES[(jobIndex - 1) % STAGE_TEMPLATES.length];
  const doneish: JobStatus[] = ["ready", "delivered", "invoiced", "paid"];
  return tpl.map(([name, hours], i) => {
    let st: JobStage["status"] = "pending";
    let actual = 0;
    if (status === "cancelled") {
      st = i === 0 ? "done" : "skipped";
      actual = i === 0 ? hours * 0.5 : 0;
    } else if (status === "on_hold") {
      st = i < 2 ? "done" : i === 2 ? "active" : "pending";
      actual = i < 2 ? hours : i === 2 ? hours * 0.3 : 0;
    } else if (doneish.includes(status)) {
      st = "done";
      actual = hours * (0.9 + (jobIndex % 3) * 0.05);
    } else if (status === "finishing") {
      st = i < tpl.length - 2 ? "done" : i === tpl.length - 2 ? "active" : "pending";
      actual = i < tpl.length - 2 ? hours : i === tpl.length - 2 ? hours * 0.4 : 0;
    } else if (status === "in_production") {
      st = i < 3 ? "done" : i === 3 ? "active" : "pending";
      actual = i < 3 ? hours : i === 3 ? hours * 0.5 : 0;
    } else if (status === "approved") {
      st = i === 0 ? "done" : i === 1 ? "active" : "pending";
      actual = i === 0 ? hours : 0;
    }
    return stage(
      jobIndex,
      i + 1,
      name,
      hours,
      st,
      Math.round(actual * 10) / 10,
      i === 0 ? "Kickoff notes on file" : ""
    );
  });
}

export interface JobSeedDef {
  title: string;
  description: string;
  status: JobStatus;
  priority: 1 | 2 | 3 | 4 | 5;
  clientId: string;
  tags: string[];
  materialIds: string[];
  dueOffsetDays: number;
  startOffsetDays?: number;
  deliveredOffsetDays?: number;
  estimatedHours: number;
  location: string;
  quoteId?: string;
  invoiceId?: string;
}

export const jobSeedDefs: JobSeedDef[] = [
  {
    title: "Walnut Dining Table",
    description: "Solid walnut dining table for 8 with breadboard ends",
    status: "in_production",
    priority: 1,
    clientId: "client-01",
    tags: ["dining","walnut"],
    materialIds: ["mat-walnut-4q","mat-fin-hardwax","mat-adh-titebond-iii"],
    dueOffsetDays: -60,
    startOffsetDays: -90,
    estimatedHours: 32,
    location: "Main Shop",
    quoteId: "quote-01",
  },
  {
    title: "White Oak Kitchen Run",
    description: "Shaker-style white oak base cabinets, 14 linear ft",
    status: "finishing",
    priority: 2,
    clientId: "client-02",
    tags: ["kitchen","cabinetry"],
    materialIds: ["mat-woak-qtr","mat-ply-birch-18","mat-hinge-blum-110","mat-slide-tandem-21","mat-fin-wb-satin"],
    dueOffsetDays: -55,
    startOffsetDays: -85,
    estimatedHours: 48,
    location: "Finish Room",
    quoteId: "quote-02",
  },
  {
    title: "Cherry Bookshelf Wall",
    description: "Floor-to-ceiling cherry library wall with ladder rail",
    status: "approved",
    priority: 2,
    clientId: "client-03",
    tags: ["library","built-in"],
    materialIds: ["mat-cherry-4q","mat-ply-map-3-4","mat-fin-wb-satin"],
    dueOffsetDays: -50,
    startOffsetDays: -80,
    estimatedHours: 48,
    location: "Install Site",
    quoteId: "quote-03",
  },
  {
    title: "Maple Island Top",
    description: "Butcher-block maple island top, 4x8",
    status: "ready",
    priority: 3,
    clientId: "client-04",
    tags: ["kitchen","counter"],
    materialIds: ["mat-maple-8q","mat-fin-hardwax","mat-adh-titebond-iii"],
    dueOffsetDays: -45,
    startOffsetDays: -75,
    estimatedHours: 56,
    location: "Assembly Bay",
    quoteId: "quote-04",
  },
  {
    title: "Sapele Media Console",
    description: "Low media console with reeded glass doors",
    status: "quoted",
    priority: 3,
    clientId: "client-05",
    tags: ["furniture","media"],
    materialIds: ["mat-sapele-ribbon","mat-gls-reeded","mat-hinge-blum-110","mat-fin-wb-satin"],
    dueOffsetDays: -40,
    estimatedHours: 68,
    location: "CNC Cell",
    quoteId: "quote-05",
  },
  {
    title: "Cedar Sauna Bench",
    description: "Western red cedar bench set for home sauna",
    status: "delivered",
    priority: 4,
    clientId: "client-06",
    tags: ["outdoor","cedar"],
    materialIds: ["mat-cedar-1x6","mat-fin-hardwax"],
    dueOffsetDays: -35,
    startOffsetDays: -65,
    deliveredOffsetDays: -40,
    estimatedHours: 68,
    location: "Main Shop",
    quoteId: "quote-06",
    invoiceId: "inv-06",
  },
  {
    title: "DF Shop Shelving",
    description: "Utility Douglas fir shelving for client warehouse",
    status: "paid",
    priority: 5,
    clientId: "client-07",
    tags: ["commercial","shelving"],
    materialIds: ["mat-df-vg","mat-mtl-bracket-l","mat-pocket-screw-125"],
    dueOffsetDays: -30,
    startOffsetDays: -60,
    deliveredOffsetDays: -35,
    estimatedHours: 80,
    location: "Finish Room",
    quoteId: "quote-07",
    invoiceId: "inv-07",
  },
  {
    title: "Walnut Nightstands Pair",
    description: "Pair of walnut nightstands with soft-close drawers",
    status: "in_production",
    priority: 2,
    clientId: "client-08",
    tags: ["bedroom","furniture"],
    materialIds: ["mat-walnut-4q","mat-ply-birch-12","mat-slide-tandem-21","mat-pull-bar-6","mat-fin-hardwax"],
    dueOffsetDays: -25,
    startOffsetDays: -55,
    estimatedHours: 96,
    location: "Install Site",
    quoteId: "quote-08",
  },
  {
    title: "Oak Entry Bench",
    description: "White oak entry bench with linen cushion",
    status: "finishing",
    priority: 3,
    clientId: "client-09",
    tags: ["furniture","entry"],
    materialIds: ["mat-woak-qtr","mat-uph-linen-nat","mat-uph-foam-2","mat-fin-wb-satin"],
    dueOffsetDays: -20,
    startOffsetDays: -50,
    estimatedHours: 100,
    location: "Assembly Bay",
    quoteId: "quote-09",
  },
  {
    title: "Painted Vanity",
    description: "Paint-grade poplar vanity with quartz-ready top",
    status: "on_hold",
    priority: 4,
    clientId: "client-10",
    tags: ["bathroom","vanity"],
    materialIds: ["mat-001-hw","mat-ply-mdf-3-4","mat-hinge-blum-110","mat-slide-tandem-21"],
    dueOffsetDays: -15,
    startOffsetDays: -45,
    estimatedHours: 108,
    location: "CNC Cell",
  },
  {
    title: "Conference Table Ash",
    description: "12-ft ash conference table with steel trestle",
    status: "invoiced",
    priority: 2,
    clientId: "client-11",
    tags: ["commercial","office"],
    materialIds: ["mat-061-hw","mat-mtl-tube-1","mat-fin-wb-satin"],
    dueOffsetDays: -10,
    startOffsetDays: -40,
    deliveredOffsetDays: -15,
    estimatedHours: 32,
    location: "Main Shop",
    quoteId: "quote-11",
    invoiceId: "inv-11",
  },
  {
    title: "Bar Front Walnut",
    description: "Restaurant bar front in walnut with brass foot rail",
    status: "approved",
    priority: 1,
    clientId: "client-12",
    tags: ["hospitality","bar"],
    materialIds: ["mat-walnut-4q","mat-mtl-brass-rod","mat-fin-walnut-stain","mat-fin-wb-satin"],
    dueOffsetDays: -5,
    startOffsetDays: -35,
    estimatedHours: 44,
    location: "Finish Room",
    quoteId: "quote-12",
  },
  {
    title: "Kids Bunk Beds Maple",
    description: "Twin-over-twin maple bunk beds with guard rails",
    status: "quoted",
    priority: 3,
    clientId: "client-13",
    tags: ["furniture","kids"],
    materialIds: ["mat-maple-8q","mat-ply-birch-18","mat-fin-wb-satin"],
    dueOffsetDays: 0,
    estimatedHours: 48,
    location: "Install Site",
    quoteId: "quote-13",
  },
  {
    title: "Open Shelving Black",
    description: "Powder-coated steel and oak open shelving units",
    status: "in_production",
    priority: 3,
    clientId: "client-14",
    tags: ["shelving","modern"],
    materialIds: ["mat-woak-qtr","mat-mtl-bracket-l","mat-fin-wb-satin"],
    dueOffsetDays: 5,
    startOffsetDays: -25,
    estimatedHours: 56,
    location: "Assembly Bay",
    quoteId: "quote-14",
  },
  {
    title: "Reception Desk",
    description: "Custom reception desk with privacy panel",
    status: "ready",
    priority: 2,
    clientId: "client-15",
    tags: ["commercial","desk"],
    materialIds: ["mat-ply-wal-3-4","mat-walnut-4q","mat-fin-wb-satin","mat-pull-bar-6"],
    dueOffsetDays: 10,
    startOffsetDays: -20,
    estimatedHours: 68,
    location: "CNC Cell",
    quoteId: "quote-15",
  },
  {
    title: "Jewelry Armoire Cherry",
    description: "Standing jewelry armoire with velvet-lined drawers",
    status: "delivered",
    priority: 4,
    clientId: "client-16",
    tags: ["furniture","bedroom"],
    materialIds: ["mat-cherry-4q","mat-slide-tandem-21","mat-knob-brass","mat-fin-wb-satin"],
    dueOffsetDays: 15,
    startOffsetDays: -15,
    deliveredOffsetDays: 10,
    estimatedHours: 76,
    location: "Main Shop",
    quoteId: "quote-16",
    invoiceId: "inv-16",
  },
  {
    title: "Outdoor Dining Set",
    description: "Teak-toned outdoor table and benches (plantation teak)",
    status: "inquiry",
    priority: 3,
    clientId: "client-17",
    tags: ["outdoor","dining"],
    materialIds: ["mat-145-hw","mat-fin-hardwax"],
    dueOffsetDays: 20,
    estimatedHours: 76,
    location: "Finish Room",
  },
  {
    title: "Wine Storage Lattice",
    description: "Mahogany wine lattice insert for pantry",
    status: "paid",
    priority: 5,
    clientId: "client-18",
    tags: ["kitchen","specialty"],
    materialIds: ["mat-085-hw","mat-fin-wb-satin"],
    dueOffsetDays: 25,
    startOffsetDays: -5,
    deliveredOffsetDays: 20,
    estimatedHours: 84,
    location: "Install Site",
    quoteId: "quote-18",
    invoiceId: "inv-18",
  },
  {
    title: "Floating Vanity Oak",
    description: "Wall-hung oak vanity with integrated pulls",
    status: "in_production",
    priority: 2,
    clientId: "client-19",
    tags: ["bathroom"],
    materialIds: ["mat-woak-qtr","mat-ply-birch-18","mat-slide-tandem-21","mat-fin-wb-satin"],
    dueOffsetDays: 30,
    startOffsetDays: 0,
    estimatedHours: 100,
    location: "Assembly Bay",
    quoteId: "quote-19",
  },
  {
    title: "Piano Bench Leather",
    description: "Piano bench with cognac leather top",
    status: "finishing",
    priority: 4,
    clientId: "client-20",
    tags: ["furniture","upholstery"],
    materialIds: ["mat-maple-8q","mat-uph-leather-cognac","mat-uph-foam-2","mat-fin-hardwax"],
    dueOffsetDays: 35,
    startOffsetDays: 5,
    estimatedHours: 108,
    location: "CNC Cell",
    quoteId: "quote-20",
  },
  {
    title: "Retail Display Fixtures",
    description: "Set of 6 oak display pedestals for boutique",
    status: "approved",
    priority: 3,
    clientId: "client-21",
    tags: ["retail","commercial"],
    materialIds: ["mat-woak-qtr","mat-ply-oak-3-4","mat-fin-wb-satin"],
    dueOffsetDays: 40,
    startOffsetDays: 10,
    estimatedHours: 32,
    location: "Main Shop",
    quoteId: "quote-21",
  },
  {
    title: "Mudroom Lockers",
    description: "Six-bay mudroom locker unit in painted maple",
    status: "quoted",
    priority: 2,
    clientId: "client-22",
    tags: ["built-in","mudroom"],
    materialIds: ["mat-maple-8q","mat-ply-map-3-4","mat-hinge-blum-110","mat-fin-wb-satin"],
    dueOffsetDays: 45,
    estimatedHours: 44,
    location: "Finish Room",
    quoteId: "quote-22",
  },
  {
    title: "Live-Edge Console",
    description: "Live-edge walnut console on steel hairpin legs",
    status: "delivered",
    priority: 3,
    clientId: "client-23",
    tags: ["furniture"],
    materialIds: ["mat-walnut-4q","mat-mtl-rod-1-2","mat-fin-hardwax"],
    dueOffsetDays: 50,
    startOffsetDays: 20,
    deliveredOffsetDays: 45,
    estimatedHours: 48,
    location: "Install Site",
    quoteId: "quote-23",
    invoiceId: "inv-23",
  },
  {
    title: "Kitchen Hood Mantle",
    description: "Decorative range hood mantle in white oak",
    status: "invoiced",
    priority: 3,
    clientId: "client-24",
    tags: ["kitchen"],
    materialIds: ["mat-woak-qtr","mat-fin-wb-satin"],
    dueOffsetDays: 55,
    startOffsetDays: 25,
    deliveredOffsetDays: 50,
    estimatedHours: 52,
    location: "Assembly Bay",
    quoteId: "quote-24",
    invoiceId: "inv-24",
  },
  {
    title: "Closet System",
    description: "Custom closet with adjustable shelves and hanging",
    status: "in_production",
    priority: 2,
    clientId: "client-25",
    tags: ["closet","built-in"],
    materialIds: ["mat-ply-map-3-4","mat-ply-map-1-4","mat-hinge-blum-110","mat-slide-tandem-21"],
    dueOffsetDays: 60,
    startOffsetDays: 30,
    estimatedHours: 68,
    location: "CNC Cell",
    quoteId: "quote-25",
  },
  {
    title: "Cafe Banquette",
    description: "Upholstered banquette seating, 20 linear ft",
    status: "on_hold",
    priority: 2,
    clientId: "client-26",
    tags: ["hospitality","upholstery"],
    materialIds: ["mat-ply-birch-18","mat-uph-foam-3","mat-uph-linen-slate","mat-df-vg"],
    dueOffsetDays: 65,
    startOffsetDays: 35,
    estimatedHours: 76,
    location: "Main Shop",
  },
  {
    title: "Writing Desk Sapele",
    description: "Compact writing desk with leather inlay",
    status: "ready",
    priority: 4,
    clientId: "client-27",
    tags: ["furniture","desk"],
    materialIds: ["mat-sapele-ribbon","mat-uph-leather-black","mat-fin-wb-satin","mat-pull-bar-6"],
    dueOffsetDays: 70,
    startOffsetDays: 40,
    estimatedHours: 84,
    location: "Finish Room",
  },
  {
    title: "Stair Handrail Walnut",
    description: "Continuous walnut handrail, 3 flights",
    status: "approved",
    priority: 1,
    clientId: "client-28",
    tags: ["architectural"],
    materialIds: ["mat-walnut-4q","mat-fin-hardwax"],
    dueOffsetDays: 75,
    startOffsetDays: 45,
    estimatedHours: 84,
    location: "Install Site",
  },
  {
    title: "Bathroom Medicine Cabinets",
    description: "Pair of recessed oak medicine cabinets",
    status: "quoted",
    priority: 4,
    clientId: "client-29",
    tags: ["bathroom"],
    materialIds: ["mat-woak-qtr","mat-gls-mirror","mat-hinge-blum-110","mat-fin-wb-satin"],
    dueOffsetDays: 80,
    estimatedHours: 100,
    location: "Assembly Bay",
  },
  {
    title: "Farmhouse Table Pine",
    description: "Paint-grade pine farmhouse table, distressed finish",
    status: "paid",
    priority: 5,
    clientId: "client-30",
    tags: ["dining"],
    materialIds: ["mat-sw-025","mat-fin-wb-satin","mat-pocket-screw-125"],
    dueOffsetDays: 85,
    startOffsetDays: 55,
    deliveredOffsetDays: 80,
    estimatedHours: 104,
    location: "CNC Cell",
  },
  {
    title: "Credenza Sliding Doors",
    description: "Walnut credenza with sliding barn-style doors",
    status: "in_production",
    priority: 2,
    clientId: "client-31",
    tags: ["furniture"],
    materialIds: ["mat-walnut-4q","mat-ply-wal-3-4","mat-fin-walnut-stain","mat-fin-wb-satin"],
    dueOffsetDays: 90,
    startOffsetDays: 60,
    estimatedHours: 36,
    location: "Main Shop",
  },
  {
    title: "Lab Workbenches",
    description: "Three maple workbenches for research lab",
    status: "delivered",
    priority: 2,
    clientId: "client-32",
    tags: ["commercial","lab"],
    materialIds: ["mat-maple-8q","mat-mtl-tube-1","mat-fin-hardwax"],
    dueOffsetDays: 95,
    startOffsetDays: 65,
    deliveredOffsetDays: 90,
    estimatedHours: 40,
    location: "Finish Room",
  },
  {
    title: "Accent Wall Slats",
    description: "White oak slat accent wall, 12x8 ft",
    status: "finishing",
    priority: 3,
    clientId: "client-33",
    tags: ["architectural","wall"],
    materialIds: ["mat-woak-qtr","mat-ply-mdf-1-2","mat-fin-wb-satin"],
    dueOffsetDays: 100,
    startOffsetDays: 70,
    estimatedHours: 48,
    location: "Install Site",
  },
  {
    title: "Round Pedestal Table",
    description: "48-in round cherry pedestal table",
    status: "cancelled",
    priority: 4,
    clientId: "client-34",
    tags: ["dining"],
    materialIds: ["mat-cherry-4q","mat-fin-wb-satin"],
    dueOffsetDays: 105,
    startOffsetDays: 75,
    estimatedHours: 52,
    location: "Assembly Bay",
  },
  {
    title: "Hotel Nightstand Run",
    description: "40 identical ash nightstands for boutique hotel",
    status: "in_production",
    priority: 1,
    clientId: "client-35",
    tags: ["hospitality","production"],
    materialIds: ["mat-061-hw","mat-ply-birch-18","mat-slide-tandem-21","mat-pull-bar-6","mat-fin-wb-satin"],
    dueOffsetDays: 110,
    startOffsetDays: 80,
    estimatedHours: 72,
    location: "CNC Cell",
  },
  {
    title: "Greenhouse Potting Bench",
    description: "Cypress potting bench with galvanized tray",
    status: "inquiry",
    priority: 5,
    clientId: "client-36",
    tags: ["outdoor"],
    materialIds: ["mat-sw-073","mat-mtl-sheet-16"],
    dueOffsetDays: 115,
    estimatedHours: 68,
    location: "Main Shop",
  },
  {
    title: "TV Wall Panel System",
    description: "Fluted oak TV wall with concealed storage",
    status: "approved",
    priority: 2,
    clientId: "client-37",
    tags: ["media","built-in"],
    materialIds: ["mat-woak-qtr","mat-ply-oak-3-4","mat-hinge-blum-110","mat-fin-wb-satin"],
    dueOffsetDays: 120,
    startOffsetDays: 90,
    estimatedHours: 84,
    location: "Finish Room",
  },
  {
    title: "Cutting Board Set",
    description: "Gift set of maple and walnut cutting boards",
    status: "paid",
    priority: 5,
    clientId: "client-38",
    tags: ["gift","small"],
    materialIds: ["mat-maple-8q","mat-walnut-4q","mat-adh-titebond-iii"],
    dueOffsetDays: 125,
    startOffsetDays: 95,
    deliveredOffsetDays: 120,
    estimatedHours: 88,
    location: "Install Site",
  },
];

function dateFromAnchor(anchorISO: string, offsetDays: number): string {
  const d = new Date(anchorISO);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function dateTimeFromAnchor(anchorISO: string, offsetDays: number, hour = 15): string {
  const d = new Date(anchorISO);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
}

/**
 * Build Job records. Pass an anchor date (default mid-2025) so relative dates stay stable.
 * BOM lines resolve unit costs from seed materials when available.
 */
export function buildSeedJobs(anchorISO: string = seedAnchorISO()): Job[] {
  return jobSeedDefs.map((def, idx) => {
    const n = idx + 1;
    const id = `job-${String(n).padStart(2, "0")}`;
    const createdAt = dateTimeFromAnchor(anchorISO, def.dueOffsetDays - 45, 10);
    const updatedAt = dateTimeFromAnchor(anchorISO, Math.min(def.dueOffsetDays, 0), 16);
    const bom = def.materialIds.map((materialId, li) =>
      bomLine(
        n,
        li + 1,
        materialId,
        2 + ((n + li) % 12) + (li === 0 ? 8 : 0),
        500 + (li % 4) * 250,
        li === 0 ? "Primary stock" : "Secondary / hardware"
      )
    );
    const job: Job = {
      id,
      number: `J-2025-${String(n).padStart(4, "0")}`,
      title: def.title,
      clientId: def.clientId,
      status: def.status,
      description: def.description,
      dueDate: dateFromAnchor(anchorISO, def.dueOffsetDays),
      startDate:
        def.startOffsetDays !== undefined
          ? dateFromAnchor(anchorISO, def.startOffsetDays)
          : undefined,
      deliveredAt:
        def.deliveredOffsetDays !== undefined
          ? dateTimeFromAnchor(anchorISO, def.deliveredOffsetDays, 14)
          : undefined,
      priority: def.priority,
      estimatedHours: def.estimatedHours,
      laborRateCents: 8500 + (n % 5) * 500,
      markupBps: 3000 + (n % 4) * 250,
      stages: stagesFor(n, def.status),
      bom,
      tags: def.tags,
      quoteId: def.quoteId,
      invoiceId: def.invoiceId,
      location: def.location,
      createdAt,
      updatedAt,
    };
    return job;
  });
}

/** Pre-built jobs using default anchor (materials must already be loadable). */
export const seedJobs: Job[] = buildSeedJobs();
