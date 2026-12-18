import "server-only";
import { format } from "date-fns";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import type { CollectionEstado } from "@/lib/collections";
import { orderTotals, expenseTotals } from "@/lib/purchasing";

export type PurchasingFilters = { supplierId?: string; from?: Date; to?: Date };

function dateWhere(from?: Date, to?: Date): Prisma.DateTimeFilter | undefined {
  if (!from && !to) return undefined;
  return { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) };
}

const MONTHS_ES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

const orderMoneySelect = {
  taxAmount: true,
  items: { select: { quantity: true, unitCost: true } },
  payments: { select: { amount: true } },
} satisfies Prisma.PurchaseOrderSelect;

// `include` only accepts relations (taxAmount is already a plain column there).
const orderMoneyInclude = {
  items: orderMoneySelect.items,
  payments: orderMoneySelect.payments,
} satisfies Prisma.PurchaseOrderInclude;

export async function getSuppliers() {
  const suppliers = await db.supplier.findMany({
    orderBy: { name: "asc" },
    include: {
      orders: { select: orderMoneySelect },
      expenses: { select: { amount: true, payments: { select: { amount: true } } } },
    },
  });
  return suppliers.map((s) => {
    const orders = s.orders.map(orderTotals);
    const expenses = s.expenses.map(expenseTotals);
    return {
      id: s.id,
      name: s.name,
      rut: s.rut,
      contactName: s.contactName,
      email: s.email,
      phone: s.phone,
      paymentTermsDays: s.paymentTermsDays,
      notes: s.notes,
      active: s.active,
      orderCount: s.orders.length,
      purchased: orders.reduce((a, o) => a + o.total, 0),
      pending:
        orders.reduce((a, o) => a + Math.max(o.saldo, 0), 0) +
        expenses.reduce((a, e) => a + Math.max(e.saldo, 0), 0),
    };
  });
}

export async function getSupplierOptions() {
  return db.supplier.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, paymentTermsDays: true },
  });
}

export type OrderFilters = PurchasingFilters & { estado?: CollectionEstado[] };

export async function getPurchaseOrders(filters: OrderFilters = {}) {
  const orders = await db.purchaseOrder.findMany({
    where: { supplierId: filters.supplierId, date: dateWhere(filters.from, filters.to) },
    orderBy: [{ date: "desc" }, { code: "desc" }],
    include: { supplier: { select: { id: true, name: true } }, ...orderMoneyInclude },
  });
  const rows = orders.map((o) => ({
    id: o.id,
    code: o.code,
    reference: o.reference,
    date: o.date,
    dueDate: o.dueDate,
    supplier: o.supplier,
    ...orderTotals(o),
  }));
  const estados = filters.estado;
  return estados && estados.length > 0 ? rows.filter((r) => estados.includes(r.estado)) : rows;
}

export async function getPurchaseOrderById(id: string) {
  const o = await db.purchaseOrder.findUnique({
    where: { id },
    include: {
      supplier: true,
      items: {
        orderBy: { position: "asc" },
        include: { product: { select: { id: true, name: true, brand: true, model: true } } },
      },
      payments: { orderBy: { date: "desc" } },
    },
  });
  if (!o) return null;
  return { ...o, ...orderTotals(o) };
}

export type PayableRow = {
  kind: "OC" | "GASTO";
  id: string;
  href: string;
  label: string;
  supplierName: string;
  category: string;
  date: Date;
  dueDate: Date | null;
  total: number;
  paid: number;
  saldo: number;
  estado: CollectionEstado;
  supplierId: string | null;
  description: string;
  notes: string | null;
  payments: { id: string; date: Date; amount: number; method: string }[];
};

/** Every amount we owe — merchandise orders and other expenses — in one list. */
export async function getPayables(
  filters: { supplierId?: string; kind?: "OC" | "GASTO"; estado?: CollectionEstado[] } = {},
): Promise<PayableRow[]> {
  const [orders, expenses] = await Promise.all([
    filters.kind === "GASTO"
      ? []
      : db.purchaseOrder.findMany({
          where: { supplierId: filters.supplierId },
          include: { supplier: { select: { name: true } }, ...orderMoneyInclude },
        }),
    filters.kind === "OC"
      ? []
      : db.expense.findMany({
          where: { supplierId: filters.supplierId },
          include: {
            supplier: { select: { name: true } },
            payments: { select: { id: true, date: true, amount: true, method: true }, orderBy: { date: "asc" } },
          },
        }),
  ]);

  const rows: PayableRow[] = [
    ...orders.map((o) => {
      const t = orderTotals(o);
      return {
        kind: "OC" as const,
        id: o.id,
        href: `/compras/ordenes/${o.id}`,
        label: o.reference ? `${o.code} · ${o.reference}` : o.code,
        supplierName: o.supplier.name,
        category: "Mercadería",
        date: o.date,
        dueDate: o.dueDate,
        total: t.total,
        paid: t.paid,
        saldo: t.saldo,
        estado: t.estado,
        supplierId: o.supplierId,
        description: o.code,
        notes: o.notes,
        payments: [],
      };
    }),
    ...expenses.map((e) => {
      const t = expenseTotals(e);
      return {
        kind: "GASTO" as const,
        id: e.id,
        href: "/compras/cuentas-por-pagar",
        label: e.description,
        supplierName: e.supplier?.name ?? "—",
        category: e.category,
        date: e.date,
        dueDate: e.dueDate,
        total: t.total,
        paid: t.paid,
        saldo: t.saldo,
        estado: t.estado,
        supplierId: e.supplierId,
        description: e.description,
        notes: e.notes,
        payments: e.payments,
      };
    }),
  ];

  const estados = filters.estado;
  const filtered = estados && estados.length > 0 ? rows.filter((r) => estados.includes(r.estado)) : rows;
  // Open items first, soonest due date on top; settled ones sink to the bottom.
  return filtered.sort((a, b) => {
    const aOpen = a.saldo > 0 ? 0 : 1;
    const bOpen = b.saldo > 0 ? 0 : 1;
    if (aOpen !== bOpen) return aOpen - bOpen;
    const ad = a.dueDate?.getTime() ?? Infinity;
    const bd = b.dueDate?.getTime() ?? Infinity;
    return ad - bd || b.date.getTime() - a.date.getTime();
  });
}

export async function getExpenses(filters: PurchasingFilters = {}) {
  const expenses = await db.expense.findMany({
    where: { supplierId: filters.supplierId, date: dateWhere(filters.from, filters.to) },
    orderBy: { date: "desc" },
    include: {
      supplier: { select: { id: true, name: true } },
      payments: { orderBy: { date: "desc" } },
    },
  });
  return expenses.map((e) => ({ ...e, ...expenseTotals(e) }));
}

export async function getPurchasingOverview(filters: PurchasingFilters) {
  const orders = await db.purchaseOrder.findMany({
    where: { supplierId: filters.supplierId, date: dateWhere(filters.from, filters.to) },
    include: { supplier: { select: { id: true, name: true } }, ...orderMoneyInclude },
  });
  const rows = orders.map((o) => ({ supplier: o.supplier, ...orderTotals(o) }));

  const purchased = rows.reduce((s, r) => s + r.total, 0);
  const paid = rows.reduce((s, r) => s + r.paid, 0);
  const debt = rows.reduce((s, r) => s + Math.max(r.saldo, 0), 0);
  const units = rows.reduce((s, r) => s + r.units, 0);
  const net = rows.reduce((s, r) => s + r.net, 0);

  const bySupplierMap = new Map<string, { name: string; purchased: number; paid: number; pending: number }>();
  for (const r of rows) {
    const e = bySupplierMap.get(r.supplier.id) ?? { name: r.supplier.name, purchased: 0, paid: 0, pending: 0 };
    e.purchased += r.total;
    e.paid += r.paid;
    e.pending += Math.max(r.saldo, 0);
    bySupplierMap.set(r.supplier.id, e);
  }
  const bySupplier = [...bySupplierMap.values()].sort((a, b) => b.purchased - a.purchased);

  const countByEstado: Record<"PAGADA" | "PARCIAL" | "PENDIENTE", number> = {
    PAGADA: 0,
    PARCIAL: 0,
    PENDIENTE: 0,
  };
  for (const r of rows) {
    if (r.estado === "PARCIAL") countByEstado.PARCIAL++;
    else if (r.estado === "PENDIENTE") countByEstado.PENDIENTE++;
    else countByEstado.PAGADA++;
  }

  // The monthly trend always shows the last 12 months, whatever period is
  // selected above — it's context for the KPIs, not another filtered view.
  const now = new Date();
  const trendFrom = new Date(Date.UTC(now.getFullYear(), now.getMonth() - 11, 1));
  const trendOrders = await db.purchaseOrder.findMany({
    where: { supplierId: filters.supplierId, date: { gte: trendFrom } },
    select: { date: true, taxAmount: true, items: { select: { quantity: true, unitCost: true } } },
  });
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
    return { key: format(d, "yyyy-MM"), label: MONTHS_ES[d.getMonth()] };
  });
  const byMonth = new Map(months.map((m) => [m.key, 0]));
  for (const o of trendOrders) {
    const key = `${o.date.getUTCFullYear()}-${String(o.date.getUTCMonth() + 1).padStart(2, "0")}`;
    if (!byMonth.has(key)) continue;
    const orderNet = o.items.reduce((s, i) => s + i.quantity * i.unitCost, 0);
    byMonth.set(key, byMonth.get(key)! + orderNet + o.taxAmount);
  }
  const trend = months.map((m) => ({ label: m.label, amount: byMonth.get(m.key) ?? 0 }));

  const payables = await getPayables({ supplierId: filters.supplierId });
  const upcoming = payables.filter((p) => p.saldo > 0 && p.dueDate).slice(0, 6);

  return {
    orderCount: rows.length,
    purchased,
    paid,
    debt,
    units,
    avgCostPerUnit: units > 0 ? Math.round(net / units) : 0,
    bySupplier,
    countByEstado,
    trend,
    upcoming,
  };
}

/**
 * Costs and profitability for a period, all derived at read time.
 * - Unit cost per product = weighted average over every purchase-order line
 *   linked to it (all history, not just the period: what a unit actually cost).
 * - Margin only counts sales of products that have a cost; the rest is
 *   reported separately so the margin is never silently overstated.
 */
export async function getProfitability(from?: Date, to?: Date) {
  const [costItems, sales, expenses, periodOrders] = await Promise.all([
    db.purchaseOrderItem.findMany({
      where: { productId: { not: null } },
      select: { productId: true, quantity: true, unitCost: true },
    }),
    db.sale.findMany({
      where: { cancelledAt: null, date: dateWhere(from, to) },
      select: {
        items: {
          select: {
            quantity: true,
            subtotal: true,
            productId: true,
            product: { select: { name: true, brand: true, model: true } },
          },
        },
      },
    }),
    db.expense.findMany({ where: { date: dateWhere(from, to) }, select: { category: true, amount: true } }),
    db.purchaseOrder.findMany({
      where: { date: dateWhere(from, to) },
      select: { items: { select: { quantity: true, unitCost: true } } },
    }),
  ]);

  const costAgg = new Map<string, { qty: number; cost: number }>();
  for (const i of costItems) {
    const e = costAgg.get(i.productId!) ?? { qty: 0, cost: 0 };
    e.qty += i.quantity;
    e.cost += i.quantity * i.unitCost;
    costAgg.set(i.productId!, e);
  }
  const avgCost = (productId: string) => {
    const e = costAgg.get(productId);
    return e && e.qty > 0 ? e.cost / e.qty : null;
  };

  type Line = {
    productId: string;
    name: string;
    brand: string;
    model: string;
    units: number;
    revenue: number;
    cost: number | null;
  };
  const byProduct = new Map<string, Line>();
  for (const s of sales) {
    for (const i of s.items) {
      const unitCost = avgCost(i.productId);
      const line = byProduct.get(i.productId) ?? {
        productId: i.productId,
        name: i.product.name,
        brand: i.product.brand,
        model: i.product.model,
        units: 0,
        revenue: 0,
        cost: unitCost === null ? null : 0,
      };
      line.units += i.quantity;
      line.revenue += i.subtotal;
      if (unitCost !== null) line.cost = (line.cost ?? 0) + i.quantity * unitCost;
      byProduct.set(i.productId, line);
    }
  }
  const lines = [...byProduct.values()];
  const withCost = lines.filter((l) => l.cost !== null);
  const withoutCost = lines.filter((l) => l.cost === null).sort((a, b) => b.revenue - a.revenue);

  const revenue = lines.reduce((s, l) => s + l.revenue, 0);
  const revenueWithCost = withCost.reduce((s, l) => s + l.revenue, 0);
  const cogs = Math.round(withCost.reduce((s, l) => s + (l.cost ?? 0), 0));
  const grossMargin = revenueWithCost - cogs;

  const brandMap = new Map<string, { brand: string; revenue: number; cost: number; units: number }>();
  for (const l of withCost) {
    const e = brandMap.get(l.brand) ?? { brand: l.brand, revenue: 0, cost: 0, units: 0 };
    e.revenue += l.revenue;
    e.cost += l.cost ?? 0;
    e.units += l.units;
    brandMap.set(l.brand, e);
  }
  const byBrand = [...brandMap.values()]
    .map((b) => ({ ...b, cost: Math.round(b.cost), margin: b.revenue - Math.round(b.cost) }))
    .sort((a, b) => b.margin - a.margin);

  const topProducts = withCost
    .map((l) => {
      const cost = Math.round(l.cost ?? 0);
      return { ...l, cost, margin: l.revenue - cost };
    })
    .sort((a, b) => b.margin - a.margin)
    .slice(0, 15);

  const expenseTotal = expenses.reduce((s, e) => s + e.amount, 0);
  const expenseByCategory = [
    ...expenses
      .reduce((m, e) => m.set(e.category, (m.get(e.category) ?? 0) + e.amount), new Map<string, number>())
      .entries(),
  ]
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);

  const purchasesNet = periodOrders.reduce(
    (s, o) => s + o.items.reduce((a, i) => a + i.quantity * i.unitCost, 0),
    0,
  );

  return {
    revenue,
    revenueWithCost,
    revenueWithoutCost: revenue - revenueWithCost,
    coveragePct: revenue > 0 ? Math.round((revenueWithCost / revenue) * 100) : 100,
    cogs,
    grossMargin,
    marginPct: revenueWithCost > 0 ? (grossMargin / revenueWithCost) * 100 : 0,
    expenseTotal,
    expenseByCategory,
    netProfit: grossMargin - expenseTotal,
    purchasesNet,
    byBrand,
    topProducts,
    withoutCost: withoutCost.slice(0, 20),
    withoutCostCount: withoutCost.length,
    productsWithCost: costAgg.size,
  };
}

/** Per-product average unit cost for the Costos table. */
export async function getProductCosts() {
  const items = await db.purchaseOrderItem.findMany({
    where: { productId: { not: null } },
    select: {
      quantity: true,
      unitCost: true,
      product: { select: { id: true, name: true, brand: true, model: true, stock: true } },
    },
  });
  const m = new Map<string, { id: string; name: string; brand: string; model: string; stock: number; qty: number; cost: number }>();
  for (const i of items) {
    const p = i.product!;
    const e = m.get(p.id) ?? { ...p, qty: 0, cost: 0 };
    e.qty += i.quantity;
    e.cost += i.quantity * i.unitCost;
    m.set(p.id, e);
  }
  return [...m.values()]
    .map((e) => ({ ...e, avgCost: Math.round(e.cost / e.qty) }))
    .sort((a, b) => b.qty - a.qty);
}
