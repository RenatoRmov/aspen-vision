import { ShoppingCart, CheckCircle2, DollarSign, Package, Calculator, CalendarClock } from "lucide-react";
import { getPurchasingOverview, getSupplierOptions } from "@/server/queries/purchasing";
import { resolvePeriod } from "@/lib/purchasing";
import { formatCLP, formatNumber, formatDateOnly } from "@/lib/format";
import { StatCard } from "@/components/dashboard/stat-card";
import { ChartCard } from "@/components/dashboard/chart-card";
import { PurchasingFilters } from "@/components/purchasing/purchasing-filters";
import { PurchasesTrendChart, OrdersStatusDonut } from "@/components/purchasing/purchasing-charts";
import { CollectionEstadoBadge } from "@/components/collections/collection-estado-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export default async function ComprasResumenPage({ searchParams }: PageProps<"/compras">) {
  const sp = await searchParams;
  const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const period = resolvePeriod(str(sp.periodo), str(sp.desde), str(sp.hasta));
  const supplierId = str(sp.proveedor);

  const [suppliers, data] = await Promise.all([
    getSupplierOptions(),
    getPurchasingOverview({ supplierId, from: period.from, to: period.to }),
  ]);

  const top = data.bySupplier.slice(0, 5);
  const rest = data.bySupplier.slice(5);
  const bars = rest.length
    ? [
        ...top,
        {
          name: "Otros",
          purchased: rest.reduce((s, r) => s + r.purchased, 0),
          paid: rest.reduce((s, r) => s + r.paid, 0),
          pending: rest.reduce((s, r) => s + r.pending, 0),
        },
      ]
    : top;
  const maxPurchased = Math.max(1, ...bars.map((b) => b.purchased));
  const today = new Date();
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());

  return (
    <div className="space-y-6">
      <PurchasingFilters suppliers={suppliers} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Total comprado" value={formatCLP(data.purchased)} icon={ShoppingCart} hint={`${formatNumber(data.orderCount)} ${data.orderCount === 1 ? "orden" : "órdenes"} de compra`} />
        <StatCard label="Total pagado" value={formatCLP(data.paid)} icon={CheckCircle2} tone="good" hint={`${pct(data.paid, data.purchased)}% del total`} />
        <StatCard
          label="Deuda proveedores"
          value={formatCLP(data.debt)}
          icon={DollarSign}
          tone={data.debt > 0 ? "warning" : "good"}
          hint={`${pct(data.debt, data.purchased)}% del total`}
        />
        <StatCard label="Piezas compradas" value={formatNumber(data.units)} icon={Package} hint="unidades" />
        <StatCard label="Costo promedio por pieza" value={formatCLP(data.avgCostPerUnit)} icon={Calculator} hint="costo neto / piezas" />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartCard title="Compras por proveedor" description="Monto total comprado por proveedor">
          {bars.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Sin compras en este período.</p>
          ) : (
            <ul className="space-y-3">
              {bars.map((b) => (
                <li key={b.name}>
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium">{b.name}</span>
                    <span className="tabular-nums">
                      {formatCLP(b.purchased)}{" "}
                      <span className="text-xs text-muted-foreground">({pct(b.purchased, data.purchased)}%)</span>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-muted">
                    <div className="h-2 rounded-full bg-chart-2" style={{ width: `${(b.purchased / maxPurchased) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </ChartCard>

        <ChartCard title="Estado de cuentas por pagar" description="Resumen de deuda por proveedor">
          {data.bySupplier.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Sin compras en este período.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Proveedor</TableHead>
                  <TableHead className="text-right">Comprado</TableHead>
                  <TableHead className="text-right">Pagado</TableHead>
                  <TableHead className="text-right">Pendiente</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.bySupplier.slice(0, 8).map((s) => (
                  <TableRow key={s.name}>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatCLP(s.purchased)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatCLP(s.paid)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatCLP(s.pending)}</TableCell>
                    <TableCell>
                      <CollectionEstadoBadge estado={s.pending === 0 ? "PAGADA" : s.paid === 0 ? "PENDIENTE" : "PARCIAL"} />
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow className="font-semibold">
                  <TableCell>Total</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCLP(data.purchased)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCLP(data.paid)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCLP(data.debt)}</TableCell>
                  <TableCell />
                </TableRow>
              </TableBody>
            </Table>
          )}
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-1">
          <ChartCard title="Evolución de compras" description="Monto de compras por mes">
            <PurchasesTrendChart data={data.trend} />
          </ChartCard>
        </div>
        <ChartCard title="Próximos vencimientos" description="Pagos a proveedores por vencer">
          {data.upcoming.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">No hay pagos pendientes con vencimiento.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Proveedor</TableHead>
                  <TableHead>Documento</TableHead>
                  <TableHead>Vencimiento</TableHead>
                  <TableHead className="text-right">Monto</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.upcoming.map((u) => {
                  const overdue = u.dueDate!.getTime() < todayUtc;
                  return (
                    <TableRow key={`${u.kind}-${u.id}`}>
                      <TableCell className="font-medium">{u.supplierName}</TableCell>
                      <TableCell className="max-w-32 truncate text-sm text-muted-foreground">{u.label}</TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs whitespace-nowrap",
                            overdue ? "bg-status-critical/10 text-status-critical" : "bg-muted text-muted-foreground",
                          )}
                        >
                          <CalendarClock className="h-3 w-3" />
                          {formatDateOnly(u.dueDate!)}
                        </span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatCLP(u.saldo)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </ChartCard>
        <ChartCard title="Órdenes de compra" description="Por estado de pago">
          <OrdersStatusDonut counts={data.countByEstado} />
        </ChartCard>
      </div>
    </div>
  );
}
