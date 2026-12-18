import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Link2Off } from "lucide-react";
import { getPurchaseOrderById } from "@/server/queries/purchasing";
import { formatCLP, formatNumber, formatDateOnly } from "@/lib/format";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/dashboard/stat-card";
import { CollectionEstadoBadge } from "@/components/collections/collection-estado-badge";
import { AddPaymentButton, DeletePaymentButton } from "@/components/purchasing/payment-dialogs";
import { DeleteOrderButton, RelinkItemsButton } from "@/components/purchasing/order-actions";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Package, DollarSign, CheckCircle2, ShoppingCart } from "lucide-react";

export default async function OrdenDetallePage({ params }: PageProps<"/compras/ordenes/[id]">) {
  const { id } = await params;
  const order = await getPurchaseOrderById(id);
  if (!order) notFound();

  const unlinked = order.items.filter((i) => !i.productId).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Orden ${order.code}`}
        description={[order.supplier.name, order.reference && `Ref. ${order.reference}`, formatDateOnly(order.date)]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" render={<Link href="/compras/ordenes" />} nativeButton={false}>
              <ArrowLeft className="h-4 w-4" />
              Volver
            </Button>
            <AddPaymentButton target={{ purchaseOrderId: order.id }} saldo={order.saldo} />
            <DeleteOrderButton orderId={order.id} code={order.code} />
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total orden" value={formatCLP(order.total)} icon={ShoppingCart} hint={`Neto ${formatCLP(order.net)} + IVA ${formatCLP(order.taxAmount)}`} />
        <StatCard label="Pagado" value={formatCLP(order.paid)} icon={CheckCircle2} tone="good" />
        <StatCard
          label="Saldo"
          value={formatCLP(order.saldo)}
          icon={DollarSign}
          tone={order.saldo > 0 ? "warning" : "good"}
          hint={order.dueDate ? `Vence ${formatDateOnly(order.dueDate)}` : "Sin vencimiento"}
        />
        <StatCard label="Piezas" value={formatNumber(order.units)} icon={Package} hint={`${order.items.length} línea(s)`} />
      </div>

      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        Estado: <CollectionEstadoBadge estado={order.estado} />
        {order.notes && <span>· {order.notes}</span>}
      </div>

      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="text-sm font-medium">Líneas de la orden</h2>
          {unlinked > 0 && (
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <Link2Off className="h-3 w-3" />
                {unlinked} sin vincular al inventario (no cuentan para el costo de ningún producto)
              </span>
              <RelinkItemsButton orderId={order.id} />
            </div>
          )}
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Modelo</TableHead>
              <TableHead>Descripción</TableHead>
              <TableHead>Producto en inventario</TableHead>
              <TableHead className="text-right">Cantidad</TableHead>
              <TableHead className="text-right">Costo unit.</TableHead>
              <TableHead className="text-right">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {order.items.map((i) => (
              <TableRow key={i.id}>
                <TableCell className="text-sm whitespace-nowrap">{i.model}</TableCell>
                <TableCell className="max-w-56 truncate text-sm text-muted-foreground">{i.description || "—"}</TableCell>
                <TableCell className="text-sm">
                  {i.product ? (
                    <Link href={`/inventario/${i.product.id}`} className="hover:underline">
                      {i.product.name} · {i.product.model}
                    </Link>
                  ) : (
                    <span className="text-muted-foreground">Sin vincular</span>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(i.quantity)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatCLP(i.unitCost)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatCLP(i.quantity * i.unitCost)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="border-b px-4 py-3">
          <h2 className="text-sm font-medium">Pagos realizados</h2>
        </div>
        {order.payments.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">Aún no se registran pagos para esta orden.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Método</TableHead>
                <TableHead>Nota</TableHead>
                <TableHead className="text-right">Monto</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {order.payments.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="text-sm whitespace-nowrap">{formatDateOnly(p.date)}</TableCell>
                  <TableCell className="text-sm">{p.method}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{p.note || "—"}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{formatCLP(p.amount)}</TableCell>
                  <TableCell>
                    <DeletePaymentButton paymentId={p.id} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}
