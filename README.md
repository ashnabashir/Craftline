# Craftline

Craftline is a local-first workshop operations app. It brings the full shop workflow into one place — clients, jobs, materials, quotes, invoices, time, expenses, suppliers, purchase orders, and reports — so you can see what is in progress, what is due, what stock you have, and what money is owed without jumping between spreadsheets.

The included sample studio is a custom furniture and cabinetry shop, but the same tools work for any made-to-order workshop that runs jobs with materials, labor, and billing.

**What you can do**

- Manage **clients** and their projects
- Run **jobs** through design, build, finish, and delivery
- Track **materials**, BOM lines, and stock levels
- Create **quotes** and **invoices**, then record payments
- Log shop **time** and **expenses**
- Order from **suppliers** with purchase orders
- Review the **dashboard** and **reports** for pipeline, cash, and inventory health

Sample data loads on first open so you can explore immediately. Edits save in your browser. No login, server, or API keys required. Sample people and companies are fictional.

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
