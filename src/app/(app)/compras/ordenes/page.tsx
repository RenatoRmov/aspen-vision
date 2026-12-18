import Link from "next/link";
import { ShoppingCart } from "lucide-react";
import { getPurchaseOrders, getSupplierOptions } from "@/server/queries/purchasing";
import { resolvePeriod } from "@/lib/purchasing";
import { parseEstadoParam } from "@/lib/collections";
import { formatCLP, formatNumber, formatDateOnly } from "@/lib/format";
import { PageHeader } from "@/components/shared/page-header";
import { PurchasingFilters } from "@/components/purchasing/purchasing-filters";
import { ImportPurchaseOrderDialog } from "@/components/purchasing/import-purchase-order-dialog";
import { CollectionEstadoBadge } from "@/components/collections/collection-estado-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default async function OrdenesPage({ searchParams }: PageProps<"/compras/ordenes">) {
  const sp = await searchParams;
  const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const period = resolvePeriod(str(sp.periodo) ?? "all", str(sp.desde), str(sp.hasta));

  const [suppliers, orders] = await Promise.all([
    getSupplierOptions(),
    getPurchaseOrders({
      supplierId: str(sp.proveedor),
      from: period.from,
      to: period.to,
      estado: parseEstadoParam(str(sp.estado)),
    }),
  ]);
  const pending = orders.reduce((s, o) => s + Math.max(o.saldo, 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Órdenes de compra"
        description={`${orders.length} orden(es) · Deuda pendiente: ${formatCLP(pending)}`}
        actions={<ImportPurchaseOrderDialog suppliers={suppliers} />}
      />
      <PurchasingFilters suppliers={suppliers} defaultPeriod="all" />

      {orders.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed py-20 text-center">
          <ShoppingCart className="h-8 w-8 text-muted-foreground" />
          <p className="font-medium">No hay órdenes de compra</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            {suppliers.length === 0
              ? "Primero crea un proveedor y luego importa su Excel de compra."
              : "Importa el Excel que envía tu proveedor para registrar una orden completa de una vez."}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Orden</TableHead>
                <TableHead>Proveedor</TableHead>
                <TableHead>Fecha</TableHead>
                <TableHead>Vence</TableHead>
                <TableHead className="text-right">Piezas</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Pagado</TableHead>
                <TableHead className="text-right">Saldo</TableHead>
                <TableHead>Estado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.map((o) => (
                <TableRow key={o.id}>
                  <TableCell>
                    <Link href={`/compras/ordenes/${o.id}`} className="font-medium hover:underline">
                      {o.code}
                    </Link>
                    {o.reference && <p className="text-xs text-muted-foreground">{o.reference}</p>}
                  </TableCell>
                  <TableCell>{o.supplier.name}</TableCell>
                  <TableCell className="text-sm whitespace-nowrap">{formatDateOnly(o.date)}</TableCell>
                  <TableCell className="text-sm whitespace-nowrap text-muted-foreground">
                    {o.dueDate ? formatDateOnly(o.dueDate) : "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatNumber(o.units)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCLP(o.total)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCLP(o.paid)}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{formatCLP(o.saldo)}</TableCell>
                  <TableCell>
                    <CollectionEstadoBadge estado={o.estado} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
