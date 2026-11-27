# Craftline

Craftline is a workshop app for custom furniture and cabinetry shops. It helps you run day-to-day shop work in one place — from the first client call to the final invoice.

Use it to:

- Keep a clear list of **clients** and what they ordered
- Track each **job** through the shop (design, build, finish, delivery)
- Watch **materials** and stock so you do not run short mid-build
- Write **quotes**, send **invoices**, and record payments
- Log **time** on the bench and shop **expenses**
- Order from **suppliers** with purchase orders
- Check **reports** for open work, money owed, and low stock

The app opens with sample shop data so you can click around right away. Your changes save in the browser. No account, no server, and no API keys. Sample people and companies are made up.

## Stack

- Next.js (App Router) + TypeScript
- Tailwind CSS + shadcn/ui
- Zod, date-fns, lucide-react

## Project layout

```
src/
  app/                 # App pages (dashboard, clients, jobs, reports, …)
  components/
    craftline/         # App UI pieces
    layout/            # Shell and navigation
    ui/                # Shared UI primitives
  data/                # Sample shop data
    catalog/           # Woods, hardware, finishes
  domain/              # Types and labels
  hooks/               # Shared React hooks
  lib/                 # Money, dates, storage helpers
  services/            # Costing, inventory, quoting, reports
  store/               # App state (saves to the browser)
```

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:4311](http://localhost:4311).

```bash
npm run build
npm start
npm run lint
npm run typecheck
```

## Sample data

The app starts with a full sample studio. Use **Settings → Reset to sample data** anytime to restore it and clear local edits.
