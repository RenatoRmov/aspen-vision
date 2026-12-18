"use server";

import { z, ZodError } from "zod";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { EXPENSE_CATEGORIES } from "@/lib/purchasing";
import { buildProductMatcher } from "@/server/purchasing-match";

// Same contract as sales.ts: nothing here throws past its own try/catch —
// this Next.js/React version turns any error thrown out of a Server Action
// into an opaque HTTP 500, so every expected failure is returned instead.
type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof ZodError) return err.issues[0]?.message ?? fallback;
  // Database/driver errors carry internals (queries, values): log, don't show.
  if (err instanceof Error && !err.name.startsWith("PrismaClient")) return err.message;
  console.error(err);
  return fallback;
}

async function run<T extends object>(
  fallback: string,
  fn: (userId: string) => Promise<T>,
): Promise<Result<T>> {
  try {
    const session = await auth();
    if (!session?.user) return { ok: false, error: "No autorizado" };
    if (!can(session.user.role, "purchasing:manage")) {
      return { ok: false, error: "No tienes permisos para gestionar compras y proveedores" };
    }
    const data = await fn(session.user.id);
    revalidatePath("/compras", "layout");
    return { ok: true, ...data };
  } catch (err) {
    return { ok: false, error: errorMessage(err, fallback) };
  }
}

// Postgres Int (32-bit): keep every CLP amount safely below the limit.
const MAX_AMOUNT = 2_000_000_000;
const MAX_AMOUNT_MSG = "El monto es demasiado grande";

const optionalText = z.string().trim().optional().transform((v) => v || null);
const optionalDate = z.union([z.coerce.date(), z.literal(""), z.null(), z.undefined()]).transform((v) =>
  v instanceof Date ? v : null,
);

// ---- Suppliers ----

const supplierSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio"),
  rut: optionalText,
  contactName: optionalText,
  email: optionalText,
  phone: optionalText,
  paymentTermsDays: z
    .union([z.coerce.number().int().min(0), z.literal(""), z.null(), z.undefined()])
    .transform((v) => (typeof v === "number" ? v : null)),
  notes: optionalText,
});

export type SupplierInput = z.input<typeof supplierSchema>;

export async function createSupplier(input: SupplierInput) {
  return run("No se pudo crear el proveedor", async () => {
    const supplier = await db.supplier.create({ data: supplierSchema.parse(input) });
    return { id: supplier.id };
  });
}

export async function updateSupplier(id: string, input: SupplierInput) {
  return run("No se pudo actualizar el proveedor", async () => {
    await db.supplier.update({ where: { id }, data: supplierSchema.parse(input) });
    return {};
  });
}

export async function setSupplierActive(id: string, active: boolean) {
  return run("No se pudo actualizar el proveedor", async () => {
    await db.supplier.update({ where: { id }, data: { active } });
    return {};
  });
}

export async function deleteSupplier(id: string) {
  return run("No se pudo eliminar el proveedor", async () => {
    const [orders, expenses] = await Promise.all([
      db.purchaseOrder.count({ where: { supplierId: id } }),
      db.expense.count({ where: { supplierId: id } }),
    ]);
    if (orders + expenses > 0) {
      throw new Error("Este proveedor ya tiene órdenes o gastos registrados. Desactívalo en vez de eliminarlo.");
    }
    await db.supplier.delete({ where: { id } });
    return {};
  });
}

// ---- Purchase orders ----

const orderItemSchema = z.object({
  model: z.string().trim().min(1, "Cada línea necesita un modelo"),
  description: optionalText,
  barcode: optionalText,
  quantity: z.coerce.number().int().min(1, "La cantidad debe ser al menos 1").max(1_000_000, "Cantidad demasiado grande"),
  unitCost: z.coerce.number().int().min(0, "El costo no puede ser negativo").max(MAX_AMOUNT, MAX_AMOUNT_MSG),
});

const orderSchema = z.object({
  supplierId: z.string().min(1, "Selecciona un proveedor"),
  reference: optionalText,
  date: z.coerce.date(),
  dueDate: optionalDate,
  taxAmount: z.coerce.number().int().min(0).max(MAX_AMOUNT, MAX_AMOUNT_MSG).default(0),
  notes: optionalText,
  items: z.array(orderItemSchema).min(1, "La orden no tiene líneas"),
});

export type PurchaseOrderInput = z.input<typeof orderSchema>;

async function nextOrderCode() {
  const last = await db.purchaseOrder.findFirst({ orderBy: { code: "desc" }, select: { code: true } });
  const n = last ? parseInt(last.code.replace(/\D/g, ""), 10) || 0 : 0;
  return `OC-${String(n + 1).padStart(6, "0")}`;
}

export async function createPurchaseOrder(input: PurchaseOrderInput) {
  return run("No se pudo registrar la orden de compra", async (userId) => {
    const data = orderSchema.parse(input);
    const matchProduct = await buildProductMatcher();
    const code = await nextOrderCode();

    const order = await db.purchaseOrder.create({
      data: {
        code,
        supplierId: data.supplierId,
        reference: data.reference,
        date: data.date,
        dueDate: data.dueDate,
        taxAmount: data.taxAmount,
        notes: data.notes,
        createdById: userId,
        items: {
          create: data.items.map((item, position) => ({
            position,
            productId: matchProduct(item)?.id ?? null,
            model: item.model,
            description: item.description,
            barcode: item.barcode,
            quantity: item.quantity,
            unitCost: item.unitCost,
          })),
        },
      },
      include: { items: { select: { productId: true } } },
    });
    return {
      id: order.id,
      code: order.code,
      linked: order.items.filter((i) => i.productId).length,
      total: order.items.length,
    };
  });
}

const orderHeaderSchema = orderSchema.omit({ supplierId: true, items: true }).extend({
  supplierId: z.string().min(1, "Selecciona un proveedor"),
});

export async function updatePurchaseOrder(id: string, input: z.input<typeof orderHeaderSchema>) {
  return run("No se pudo actualizar la orden", async () => {
    await db.purchaseOrder.update({ where: { id }, data: orderHeaderSchema.parse(input) });
    return {};
  });
}

export async function deletePurchaseOrder(id: string) {
  return run("No se pudo eliminar la orden", async () => {
    await db.purchaseOrder.delete({ where: { id } });
    return {};
  });
}

/** Re-runs the catalog match for lines that were left unlinked (e.g. after importing more inventory). */
export async function relinkPurchaseOrderItems(orderId: string) {
  return run("No se pudieron vincular los productos", async () => {
    const matchProduct = await buildProductMatcher();
    const pending = await db.purchaseOrderItem.findMany({ where: { orderId, productId: null } });
    let linked = 0;
    for (const item of pending) {
      const product = matchProduct(item);
      if (!product) continue;
      await db.purchaseOrderItem.update({ where: { id: item.id }, data: { productId: product.id } });
      linked++;
    }
    return { linked, stillPending: pending.length - linked };
  });
}

// ---- Expenses (other accounts payable) ----

const expenseSchema = z.object({
  category: z.string().refine((c) => (EXPENSE_CATEGORIES as readonly string[]).includes(c), "Selecciona una categoría"),
  description: z.string().trim().min(1, "La descripción es obligatoria"),
  supplierId: z.string().optional().transform((v) => v || null),
  date: z.coerce.date(),
  dueDate: optionalDate,
  amount: z.coerce.number().int().min(1, "El monto debe ser mayor a 0").max(MAX_AMOUNT, MAX_AMOUNT_MSG),
  notes: optionalText,
});

export type ExpenseInput = z.input<typeof expenseSchema>;

export async function createExpense(input: ExpenseInput) {
  return run("No se pudo registrar la cuenta por pagar", async (userId) => {
    const expense = await db.expense.create({ data: { ...expenseSchema.parse(input), createdById: userId } });
    return { id: expense.id };
  });
}

export async function updateExpense(id: string, input: ExpenseInput) {
  return run("No se pudo actualizar la cuenta por pagar", async () => {
    await db.expense.update({ where: { id }, data: expenseSchema.parse(input) });
    return {};
  });
}

export async function deleteExpense(id: string) {
  return run("No se pudo eliminar la cuenta por pagar", async () => {
    await db.expense.delete({ where: { id } });
    return {};
  });
}

// ---- Payments we make ----

const paymentSchema = z
  .object({
    purchaseOrderId: z.string().optional(),
    expenseId: z.string().optional(),
    date: z.coerce.date(),
    amount: z.coerce.number().int().min(1, "El monto debe ser mayor a 0").max(MAX_AMOUNT, MAX_AMOUNT_MSG),
    method: z.string().trim().min(1, "Indica el método de pago"),
    note: optionalText,
  })
  .refine((v) => !!v.purchaseOrderId !== !!v.expenseId, { message: "El pago debe asociarse a una orden o a un gasto" });

export type SupplierPaymentInput = z.input<typeof paymentSchema>;

export async function createSupplierPayment(input: SupplierPaymentInput) {
  return run("No se pudo registrar el pago", async (userId) => {
    const data = paymentSchema.parse(input);
    await db.supplierPayment.create({
      data: {
        purchaseOrderId: data.purchaseOrderId || null,
        expenseId: data.expenseId || null,
        date: data.date,
        amount: data.amount,
        method: data.method,
        note: data.note,
        createdById: userId,
      },
    });
    return {};
  });
}

export async function deleteSupplierPayment(id: string) {
  return run("No se pudo eliminar el pago", async () => {
    await db.supplierPayment.delete({ where: { id } });
    return {};
  });
}
