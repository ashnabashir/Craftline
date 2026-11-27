import type { AppState } from "@/domain/types";
import { APP_STATE_VERSION } from "@/domain/constants";
import { seedAnchorISO } from "@/data/seed-anchor";
import { seedSettings } from "@/data/seed-settings";
import { seedClients } from "@/data/seed-clients";
import { seedSuppliers } from "@/data/seed-suppliers";
import { seedMaterials } from "@/data/seed-materials";
import { buildSeedJobs } from "@/data/seed-jobs";
import { seedQuotes } from "@/data/seed-quotes";
import { seedInvoices, seedPayments } from "@/data/seed-invoices";
import { buildSeedTimeEntries } from "@/data/seed-time";
import { seedExpenses } from "@/data/seed-expenses";
import { seedPurchaseOrders } from "@/data/seed-purchase-orders";
import { seedActivity } from "@/data/seed-activity";

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`Seed integrity error: ${message}`);
  }
}

/**
 * Assemble a full AppState from seed modules and verify referential integrity.
 * Transactional seed dates are anchored to today so demo KPIs stay current.
 */
export function buildSeedState(): AppState {
  const anchor = seedAnchorISO();
  const clients = seedClients;
  const suppliers = seedSuppliers;
  const materials = seedMaterials;
  const jobs = buildSeedJobs(anchor);
  const quotes = seedQuotes;
  const invoices = seedInvoices;
  const payments = seedPayments;
  const timeEntries = buildSeedTimeEntries(anchor, jobs);
  const expenses = seedExpenses;
  const purchaseOrders = seedPurchaseOrders;
  const activity = seedActivity;

  const clientIds = new Set(clients.map((c) => c.id));
  const supplierIds = new Set(suppliers.map((s) => s.id));
  const materialIds = new Set(materials.map((m) => m.id));
  const jobIds = new Set(jobs.map((j) => j.id));
  const quoteIds = new Set(quotes.map((q) => q.id));
  const invoiceIds = new Set(invoices.map((i) => i.id));
  const stageIds = new Set(jobs.flatMap((j) => j.stages.map((s) => s.id)));

  for (const job of jobs) {
    assert(clientIds.has(job.clientId), `job ${job.id} references missing client ${job.clientId}`);
    if (job.quoteId) {
      assert(quoteIds.has(job.quoteId), `job ${job.id} references missing quote ${job.quoteId}`);
    }
    if (job.invoiceId) {
      assert(invoiceIds.has(job.invoiceId), `job ${job.id} references missing invoice ${job.invoiceId}`);
    }
    for (const line of job.bom) {
      assert(
        materialIds.has(line.materialId),
        `job ${job.id} BOM ${line.id} references missing material ${line.materialId}`
      );
    }
  }

  for (const quote of quotes) {
    assert(clientIds.has(quote.clientId), `quote ${quote.id} references missing client ${quote.clientId}`);
    if (quote.jobId) {
      assert(jobIds.has(quote.jobId), `quote ${quote.id} references missing job ${quote.jobId}`);
    }
    for (const line of quote.lines) {
      if (line.materialId) {
        assert(
          materialIds.has(line.materialId),
          `quote ${quote.id} line references missing material ${line.materialId}`
        );
      }
    }
  }

  for (const invoice of invoices) {
    assert(
      clientIds.has(invoice.clientId),
      `invoice ${invoice.id} references missing client ${invoice.clientId}`
    );
    if (invoice.jobId) {
      assert(jobIds.has(invoice.jobId), `invoice ${invoice.id} references missing job ${invoice.jobId}`);
    }
    if (invoice.quoteId) {
      assert(
        quoteIds.has(invoice.quoteId),
        `invoice ${invoice.id} references missing quote ${invoice.quoteId}`
      );
    }
  }

  for (const payment of payments) {
    assert(
      invoiceIds.has(payment.invoiceId),
      `payment ${payment.id} references missing invoice ${payment.invoiceId}`
    );
    assert(
      clientIds.has(payment.clientId),
      `payment ${payment.id} references missing client ${payment.clientId}`
    );
  }

  for (const entry of timeEntries) {
    assert(jobIds.has(entry.jobId), `time ${entry.id} references missing job ${entry.jobId}`);
    if (entry.stageId) {
      assert(
        stageIds.has(entry.stageId),
        `time ${entry.id} references missing stage ${entry.stageId}`
      );
    }
  }

  for (const expense of expenses) {
    if (expense.jobId) {
      assert(
        jobIds.has(expense.jobId),
        `expense ${expense.id} references missing job ${expense.jobId}`
      );
    }
    if (expense.supplierId) {
      assert(
        supplierIds.has(expense.supplierId),
        `expense ${expense.id} references missing supplier ${expense.supplierId}`
      );
    }
  }

  for (const po of purchaseOrders) {
    assert(
      supplierIds.has(po.supplierId),
      `PO ${po.id} references missing supplier ${po.supplierId}`
    );
    for (const line of po.lines) {
      assert(
        materialIds.has(line.materialId),
        `PO ${po.id} line references missing material ${line.materialId}`
      );
    }
  }

  for (const mat of materials) {
    if (mat.supplierId) {
      assert(
        supplierIds.has(mat.supplierId),
        `material ${mat.id} references missing supplier ${mat.supplierId}`
      );
    }
  }

  return {
    version: APP_STATE_VERSION,
    settings: seedSettings,
    clients,
    suppliers,
    materials,
    jobs,
    quotes,
    invoices,
    payments,
    timeEntries,
    expenses,
    purchaseOrders,
    activity,
  };
}
