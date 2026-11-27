"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";

function subscribeNoop() {
  return () => undefined;
}
import type {
  ActivityEvent,
  AppState,
  Client,
  Expense,
  Invoice,
  Job,
  Material,
  Payment,
  PurchaseOrder,
  Quote,
  StudioSettings,
  Supplier,
  TimeEntry,
} from "@/domain/types";
import { buildSeedState } from "@/data/build-seed-state";
import { loadState, saveState, clearStoredState } from "@/lib/storage";
import { nowISO } from "@/lib/dates";
import { newId } from "@/lib/ids";

type Action =
  | { type: "hydrate"; state: AppState }
  | { type: "reset" }
  | { type: "settings"; settings: StudioSettings }
  | { type: "upsertClient"; client: Client }
  | { type: "removeClient"; id: string }
  | { type: "upsertSupplier"; supplier: Supplier }
  | { type: "removeSupplier"; id: string }
  | { type: "upsertMaterial"; material: Material }
  | { type: "removeMaterial"; id: string }
  | { type: "setMaterials"; materials: Material[] }
  | { type: "upsertJob"; job: Job }
  | { type: "removeJob"; id: string }
  | { type: "upsertQuote"; quote: Quote }
  | { type: "removeQuote"; id: string }
  | { type: "upsertInvoice"; invoice: Invoice }
  | { type: "removeInvoice"; id: string }
  | { type: "addPayment"; payment: Payment; invoice?: Invoice }
  | { type: "upsertTime"; entry: TimeEntry }
  | { type: "removeTime"; id: string }
  | { type: "upsertExpense"; expense: Expense }
  | { type: "removeExpense"; id: string }
  | { type: "upsertPO"; po: PurchaseOrder }
  | { type: "removePO"; id: string }
  | { type: "log"; event: ActivityEvent };

function upsertById<T extends { id: string }>(list: T[], item: T): T[] {
  const idx = list.findIndex((x) => x.id === item.id);
  if (idx === -1) return [...list, item];
  const next = [...list];
  next[idx] = item;
  return next;
}

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case "hydrate":
      return action.state;
    case "reset":
      return buildSeedState();
    case "settings":
      return { ...state, settings: action.settings };
    case "upsertClient":
      return { ...state, clients: upsertById(state.clients, action.client) };
    case "removeClient":
      return { ...state, clients: state.clients.filter((c) => c.id !== action.id) };
    case "upsertSupplier":
      return { ...state, suppliers: upsertById(state.suppliers, action.supplier) };
    case "removeSupplier":
      return { ...state, suppliers: state.suppliers.filter((s) => s.id !== action.id) };
    case "upsertMaterial":
      return { ...state, materials: upsertById(state.materials, action.material) };
    case "removeMaterial":
      return { ...state, materials: state.materials.filter((m) => m.id !== action.id) };
    case "setMaterials":
      return { ...state, materials: action.materials };
    case "upsertJob":
      return { ...state, jobs: upsertById(state.jobs, action.job) };
    case "removeJob":
      return { ...state, jobs: state.jobs.filter((j) => j.id !== action.id) };
    case "upsertQuote":
      return { ...state, quotes: upsertById(state.quotes, action.quote) };
    case "removeQuote":
      return { ...state, quotes: state.quotes.filter((q) => q.id !== action.id) };
    case "upsertInvoice":
      return { ...state, invoices: upsertById(state.invoices, action.invoice) };
    case "removeInvoice":
      return { ...state, invoices: state.invoices.filter((i) => i.id !== action.id) };
    case "addPayment": {
      const payments = [...state.payments, action.payment];
      const invoices = action.invoice
        ? upsertById(state.invoices, action.invoice)
        : state.invoices;
      return { ...state, payments, invoices };
    }
    case "upsertTime":
      return { ...state, timeEntries: upsertById(state.timeEntries, action.entry) };
    case "removeTime":
      return { ...state, timeEntries: state.timeEntries.filter((t) => t.id !== action.id) };
    case "upsertExpense":
      return { ...state, expenses: upsertById(state.expenses, action.expense) };
    case "removeExpense":
      return { ...state, expenses: state.expenses.filter((e) => e.id !== action.id) };
    case "upsertPO":
      return { ...state, purchaseOrders: upsertById(state.purchaseOrders, action.po) };
    case "removePO":
      return {
        ...state,
        purchaseOrders: state.purchaseOrders.filter((p) => p.id !== action.id),
      };
    case "log":
      return { ...state, activity: [action.event, ...state.activity].slice(0, 500) };
    default:
      return state;
  }
}

interface AppStoreValue {
  ready: boolean;
  state: AppState;
  resetToSeed: () => void;
  updateSettings: (settings: StudioSettings) => void;
  saveClient: (client: Client) => void;
  deleteClient: (id: string) => void;
  saveSupplier: (supplier: Supplier) => void;
  deleteSupplier: (id: string) => void;
  saveMaterial: (material: Material) => void;
  deleteMaterial: (id: string) => void;
  replaceMaterials: (materials: Material[]) => void;
  saveJob: (job: Job) => void;
  deleteJob: (id: string) => void;
  saveQuote: (quote: Quote) => void;
  deleteQuote: (id: string) => void;
  saveInvoice: (invoice: Invoice) => void;
  deleteInvoice: (id: string) => void;
  recordPayment: (payment: Omit<Payment, "id" | "createdAt">, invoice?: Invoice) => void;
  saveTime: (entry: TimeEntry) => void;
  deleteTime: (id: string) => void;
  saveExpense: (expense: Expense) => void;
  deleteExpense: (id: string) => void;
  savePO: (po: PurchaseOrder) => void;
  deletePO: (id: string) => void;
  logActivity: (
    partial: Omit<ActivityEvent, "id" | "at"> & { at?: string }
  ) => void;
}

const AppStoreContext = createContext<AppStoreValue | null>(null);

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, null as unknown as AppState, () =>
    buildSeedState()
  );
  // false during SSR, true on the client — avoids localStorage hydration mismatch
  const ready = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const skipNextPersist = useRef(true);

  useEffect(() => {
    if (!ready) return;
    const loaded = loadState();
    dispatch({
      type: "hydrate",
      state: loaded.ok ? loaded.state : buildSeedState(),
    });
    // Skip the persist pass that would otherwise write the SSR seed over saved data.
    skipNextPersist.current = true;
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    if (skipNextPersist.current) {
      skipNextPersist.current = false;
      return;
    }
    saveState(state);
  }, [state, ready]);

  const logActivity = useCallback(
    (partial: Omit<ActivityEvent, "id" | "at"> & { at?: string }) => {
      dispatch({
        type: "log",
        event: {
          id: newId(),
          at: partial.at ?? nowISO(),
          kind: partial.kind,
          entityType: partial.entityType,
          entityId: partial.entityId,
          summary: partial.summary,
          detail: partial.detail,
        },
      });
    },
    []
  );

  const value = useMemo<AppStoreValue>(
    () => ({
      ready,
      state,
      resetToSeed: () => {
        clearStoredState();
        dispatch({ type: "reset" });
      },
      updateSettings: (settings) => dispatch({ type: "settings", settings }),
      saveClient: (client) => dispatch({ type: "upsertClient", client }),
      deleteClient: (id) => dispatch({ type: "removeClient", id }),
      saveSupplier: (supplier) => dispatch({ type: "upsertSupplier", supplier }),
      deleteSupplier: (id) => dispatch({ type: "removeSupplier", id }),
      saveMaterial: (material) => dispatch({ type: "upsertMaterial", material }),
      deleteMaterial: (id) => dispatch({ type: "removeMaterial", id }),
      replaceMaterials: (materials) => dispatch({ type: "setMaterials", materials }),
      saveJob: (job) => dispatch({ type: "upsertJob", job }),
      deleteJob: (id) => dispatch({ type: "removeJob", id }),
      saveQuote: (quote) => dispatch({ type: "upsertQuote", quote }),
      deleteQuote: (id) => dispatch({ type: "removeQuote", id }),
      saveInvoice: (invoice) => dispatch({ type: "upsertInvoice", invoice }),
      deleteInvoice: (id) => dispatch({ type: "removeInvoice", id }),
      recordPayment: (payment, invoice) =>
        dispatch({
          type: "addPayment",
          payment: { ...payment, id: newId(), createdAt: nowISO() },
          invoice,
        }),
      saveTime: (entry) => dispatch({ type: "upsertTime", entry }),
      deleteTime: (id) => dispatch({ type: "removeTime", id }),
      saveExpense: (expense) => dispatch({ type: "upsertExpense", expense }),
      deleteExpense: (id) => dispatch({ type: "removeExpense", id }),
      savePO: (po) => dispatch({ type: "upsertPO", po }),
      deletePO: (id) => dispatch({ type: "removePO", id }),
      logActivity,
    }),
    [ready, state, logActivity]
  );

  return <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>;
}

export function useAppStore(): AppStoreValue {
  const ctx = useContext(AppStoreContext);
  if (!ctx) throw new Error("useAppStore must be used within AppStoreProvider");
  return ctx;
}
