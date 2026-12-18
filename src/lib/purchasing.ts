/** Pure helpers for Compras y Proveedores — no DB/server dependency so server queries and client forms share the same rules. */
import { computeEstado, computeSaldo, type CollectionEstado } from "@/lib/collections";

export const EXPENSE_CATEGORIES = [
  "Publicidad",
  "Flete / Envíos",
  "Arriendo",
  "Sueldos / Honorarios",
  "Servicios básicos",
  "Impuestos",
  "Otros",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export type OrderMoneyInput = {
  taxAmount: number;
  items: { quantity: number; unitCost: number }[];
  payments: { amount: number }[];
};

/** An order's net/total/saldo are always derived from its items and payments, never stored. */
export function orderTotals(o: OrderMoneyInput) {
  const net = o.items.reduce((s, i) => s + i.quantity * i.unitCost, 0);
  const total = net + o.taxAmount;
  const paid = o.payments.reduce((s, p) => s + p.amount, 0);
  const saldo = computeSaldo(total, paid);
  return {
    net,
    total,
    paid,
    saldo,
    units: o.items.reduce((s, i) => s + i.quantity, 0),
    estado: computeEstado(saldo, total) as CollectionEstado,
  };
}

export function expenseTotals(e: { amount: number; payments: { amount: number }[] }) {
  const paid = e.payments.reduce((s, p) => s + p.amount, 0);
  const saldo = computeSaldo(e.amount, paid);
  return { total: e.amount, paid, saldo, estado: computeEstado(saldo, e.amount) as CollectionEstado };
}

/** Same normalization both for the catalog and for imported rows, so "6211 K2657", "6211-k2657" and "6211K2657" are one model. */
export function normalizeModel(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export type PeriodKey = "12m" | "6m" | "year" | "all" | "custom";

export const PERIOD_LABEL: Record<PeriodKey, string> = {
  "12m": "Últimos 12 meses",
  "6m": "Últimos 6 meses",
  year: "Este año",
  all: "Todo el historial",
  custom: "Personalizado",
};

/** Resolves the `periodo`/`desde`/`hasta` URL params into a calendar-date window (UTC midnight, like every other pure date in the app). */
export function resolvePeriod(
  periodo: string | undefined,
  desde: string | undefined,
  hasta: string | undefined,
  now = new Date(),
): { key: PeriodKey; from?: Date; to?: Date } {
  const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));
  const y = now.getFullYear();
  const m = now.getMonth();
  if (desde || hasta) {
    return {
      key: "custom",
      from: desde ? new Date(`${desde}T00:00:00.000Z`) : undefined,
      to: hasta ? new Date(`${hasta}T23:59:59.999Z`) : undefined,
    };
  }
  switch (periodo) {
    case "6m":
      return { key: "6m", from: utc(y, m - 5, 1) };
    case "year":
      return { key: "year", from: utc(y, 0, 1) };
    case "all":
      return { key: "all" };
    case "12m":
    default:
      return { key: "12m", from: utc(y, m - 11, 1) };
  }
}
