import type { AppState } from "@/domain/types";
import { APP_STATE_VERSION, STORAGE_KEY } from "@/domain/constants";
import { buildSeedState } from "@/data/build-seed-state";

export type StorageResult =
  | { ok: true; state: AppState; migrated: boolean }
  | { ok: false; error: string };

const STATE_VERSION = APP_STATE_VERSION;

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function isValidAppStateShape(value: Partial<AppState>): boolean {
  return (
    !!value.settings &&
    Array.isArray(value.clients) &&
    Array.isArray(value.jobs) &&
    Array.isArray(value.materials) &&
    Array.isArray(value.quotes) &&
    Array.isArray(value.invoices) &&
    Array.isArray(value.payments) &&
    Array.isArray(value.timeEntries) &&
    Array.isArray(value.expenses) &&
    Array.isArray(value.suppliers) &&
    Array.isArray(value.purchaseOrders) &&
    Array.isArray(value.activity)
  );
}

/** Version migrations stub — extend as schema evolves. */
export function migrateState(raw: unknown): { state: AppState; migrated: boolean } {
  if (!raw || typeof raw !== "object") {
    return { state: buildSeedState(), migrated: true };
  }

  const candidate = raw as Partial<AppState> & { version?: number };
  const version = typeof candidate.version === "number" ? candidate.version : 0;

  if (version === STATE_VERSION && isValidAppStateShape(candidate)) {
    return { state: candidate as AppState, migrated: false };
  }

  const seed = buildSeedState();
  const merged: AppState = {
    ...seed,
    ...candidate,
    version: STATE_VERSION,
    settings: { ...seed.settings, ...(candidate.settings ?? {}) },
    clients: Array.isArray(candidate.clients) ? candidate.clients : seed.clients,
    suppliers: Array.isArray(candidate.suppliers) ? candidate.suppliers : seed.suppliers,
    materials: Array.isArray(candidate.materials) ? candidate.materials : seed.materials,
    jobs: Array.isArray(candidate.jobs) ? candidate.jobs : seed.jobs,
    quotes: Array.isArray(candidate.quotes) ? candidate.quotes : seed.quotes,
    invoices: Array.isArray(candidate.invoices) ? candidate.invoices : seed.invoices,
    payments: Array.isArray(candidate.payments) ? candidate.payments : seed.payments,
    timeEntries: Array.isArray(candidate.timeEntries)
      ? candidate.timeEntries
      : seed.timeEntries,
    expenses: Array.isArray(candidate.expenses) ? candidate.expenses : seed.expenses,
    purchaseOrders: Array.isArray(candidate.purchaseOrders)
      ? candidate.purchaseOrders
      : seed.purchaseOrders,
    activity: Array.isArray(candidate.activity) ? candidate.activity : seed.activity,
  };

  return { state: merged, migrated: true };
}

export function loadState(): StorageResult {
  if (!isBrowser()) {
    return { ok: true, state: buildSeedState(), migrated: false };
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = buildSeedState();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return { ok: true, state: seed, migrated: false };
    }
    const parsed = JSON.parse(raw) as unknown;
    const { state, migrated } = migrateState(parsed);
    if (migrated) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }
    return { ok: true, state, migrated };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load state";
    return { ok: false, error: message };
  }
}

export function saveState(state: AppState): StorageResult {
  if (!isBrowser()) {
    return { ok: true, state, migrated: false };
  }

  try {
    const payload: AppState = { ...state, version: STATE_VERSION };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return { ok: true, state: payload, migrated: false };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save state";
    return { ok: false, error: message };
  }
}

export function clearStoredState(): void {
  if (!isBrowser()) return;
  window.localStorage.removeItem(STORAGE_KEY);
}

export function exportStateJson(state: AppState): string {
  return JSON.stringify(state, null, 2);
}

export function importStateJson(json: string): StorageResult {
  try {
    const parsed = JSON.parse(json) as unknown;
    const { state, migrated } = migrateState(parsed);
    const saved = saveState(state);
    if (!saved.ok) return saved;
    return { ok: true, state, migrated };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid JSON";
    return { ok: false, error: message };
  }
}
