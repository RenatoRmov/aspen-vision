import { Fragment } from "react";
import Link from "next/link";
import { CreditCard } from "lucide-react";
import { getPayables, getSupplierOptions } from "@/server/queries/purchasing";
import { parseEstadoParam } from "@/lib/collections";
import { formatCLP, formatDateOnly } from "@/lib/format";
import { PageHeader } from "@/components/shared/page-header";
import { CollectionEstadoBadge } from "@/components/collections/collection-estado-badge";
import { AddExpenseButton, ExpenseRowActions, PayablesFilters } from "@/components/purchasing/expense-dialogs";
import { AddPaymentButton, DeletePaymentButton } from "@/components/purchasing/payment-dialogs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export default async function CuentasPorPagarPage({ searchParams }: PageProps<"/compras/cuentas-por-pagar">) {
  const sp = await searchParams;
  const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const tipo = str(sp.tipo);

  const [suppliers, rows] = await Promise.all([
    getSupplierOptions(),
    getPayables({
      supplierId: str(sp.proveedor),
      kind: tipo === "OC" || tipo === "GASTO" ? tipo : undefined,
      estado: parseEstadoParam(str(sp.estado)),
    }),
  ]);
  const pending = rows.reduce((s, r) => s + Math.max(r.saldo, 0), 0);
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cuentas por pagar"
        description={`${rows.length} documento(s) · Total por pagar: ${formatCLP(pending)}`}
        actions={<AddExpenseButton suppliers={suppliers} />}
      />
      <PayablesFilters suppliers={suppliers} />

      {rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed py-20 text-center">
          <CreditCard className="h-8 w-8 text-muted-foreground" />
          <p className="font-medium">No hay cuentas por pagar</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Aquí aparecen las órdenes de compra y los demás gastos (publicidad, fletes, arriendo…) que debes pagar.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Documento</TableHead>
                <TableHead>Proveedor</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Fecha</TableHead>
                <TableHead>Vence</TableHead>
                <TableHead className="text-right">Monto total</TableHead>
                <TableHead className="text-right">Pagado</TableHead>
                <TableHead className="text-right">Saldo</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => {
                const overdue = r.saldo > 0 && r.dueDate && r.dueDate.getTime() < todayUtc;
                return (
                  <Fragment key={`${r.kind}-${r.id}`}>
                    <TableRow className={r.payments.length > 0 ? "border-b-0" : ""}>
                      <TableCell className="max-w-56 truncate font-medium" title={r.label}>
                        {r.kind === "OC" ? (
                          <Link href={r.href} className="hover:underline">
                            {r.label}
                          </Link>
                        ) : (
                          r.label
                        )}
                      </TableCell>
                      <TableCell className="text-sm">{r.supplierName}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{r.category}</TableCell>
                      <TableCell className="text-sm whitespace-nowrap">{formatDateOnly(r.date)}</TableCell>
                      <TableCell className={cn("text-sm whitespace-nowrap", overdue ? "font-medium text-status-critical" : "text-muted-foreground")}>
                        {r.dueDate ? formatDateOnly(r.dueDate) : "—"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatCLP(r.total)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCLP(r.paid)}</TableCell>
                      <TableCell className="text-right font-medium tabular-nums">{formatCLP(r.saldo)}</TableCell>
                      <TableCell>
                        <CollectionEstadoBadge estado={r.estado} />
                      </TableCell>
                      <TableCell>
                        {r.kind === "GASTO" ? (
                          <ExpenseRowActions expense={r} suppliers={suppliers} />
                        ) : (
                          r.saldo > 0 && (
                            <div className="flex justify-end">
                              <AddPaymentButton target={{ purchaseOrderId: r.id }} saldo={r.saldo} label="Pagar" size="sm" />
                            </div>
                          )
                        )}
                      </TableCell>
                    </TableRow>
                    {r.payments.map((p, i) => (
                      <TableRow key={p.id} className={i === r.payments.length - 1 ? "" : "border-b-0"}>
                        <TableCell colSpan={9} className="py-1 pl-6 text-xs text-muted-foreground">
                          Pago {i + 1} — {formatDateOnly(p.date)} — {formatCLP(p.amount)} · {p.method}
                        </TableCell>
                        <TableCell className="py-1 text-right">
                          <DeletePaymentButton paymentId={p.id} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
