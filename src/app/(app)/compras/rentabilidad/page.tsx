import Link from "next/link";
import { TrendingUp, Receipt, Percent, Wallet, TriangleAlert, ShoppingBag } from "lucide-react";
import { getProfitability } from "@/server/queries/purchasing";
import { resolvePeriod } from "@/lib/purchasing";
import { formatCLP, formatNumber } from "@/lib/format";
import { StatCard } from "@/components/dashboard/stat-card";
import { ChartCard } from "@/components/dashboard/chart-card";
import { PurchasingFilters } from "@/components/purchasing/purchasing-filters";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export default async function RentabilidadPage({ searchParams }: PageProps<"/compras/rentabilidad">) {
  const sp = await searchParams;
  const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const period = resolvePeriod(str(sp.periodo), str(sp.desde), str(sp.hasta));
  const p = await getProfitability(period.from, period.to);
  const signedCLP = (n: number) => (n < 0 ? `-${formatCLP(-n)}` : formatCLP(n));
  const marginPct = (margin: number, revenue: number) => (revenue > 0 ? `${((margin / revenue) * 100).toFixed(1)}%` : "—");

  return (
    <div className="space-y-6">
      <PurchasingFilters showSupplier={false} />

      {p.coveragePct < 100 && (
        <div className="flex gap-2 rounded-xl border border-status-warning/40 bg-status-warning/10 px-4 py-3 text-sm">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#8a5a00]" />
          <p>
            El margen se calcula solo sobre las ventas de productos con costo conocido ({p.coveragePct}% de las ventas
            del período, {formatCLP(p.revenueWithCost)} de {formatCLP(p.revenue)}).{" "}
            {p.withoutCostCount} producto(s) vendidos aún no tienen costo: se obtiene al importar una orden de compra que
            los incluya.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Ventas netas" value={formatCLP(p.revenue)} icon={ShoppingBag} hint="Ventas del período, sin IVA" />
        <StatCard label="Costo de ventas" value={formatCLP(p.cogs)} icon={Receipt} hint="Costo promedio × unidades vendidas" />
        <StatCard
          label="Margen bruto"
          value={signedCLP(p.grossMargin)}
          icon={TrendingUp}
          tone={p.grossMargin >= 0 ? "good" : "critical"}
          hint={`${p.marginPct.toFixed(1)}% sobre ventas con costo`}
        />
        <StatCard label="Gastos operacionales" value={formatCLP(p.expenseTotal)} icon={Wallet} hint="Cuentas por pagar del período" />
        <StatCard
          label="Utilidad neta"
          value={signedCLP(p.netProfit)}
          icon={Percent}
          tone={p.netProfit >= 0 ? "good" : "critical"}
          hint="Margen bruto − gastos"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartCard title="Rentabilidad por marca" description="Margen bruto de las ventas con costo conocido">
          {p.byBrand.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Sin ventas con costo conocido en este período.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Marca</TableHead>
                  <TableHead className="text-right">Unidades</TableHead>
                  <TableHead className="text-right">Ventas</TableHead>
                  <TableHead className="text-right">Costo</TableHead>
                  <TableHead className="text-right">Margen</TableHead>
                  <TableHead className="text-right">%</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {p.byBrand.map((b) => (
                  <TableRow key={b.brand}>
                    <TableCell className="font-medium">{b.brand}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatNumber(b.units)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatCLP(b.revenue)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatCLP(b.cost)}</TableCell>
                    <TableCell className={cn("text-right font-medium tabular-nums", b.margin < 0 && "text-status-critical")}>
                      {signedCLP(b.margin)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{marginPct(b.margin, b.revenue)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </ChartCard>

        <ChartCard title="Gastos por categoría" description="Cuentas por pagar del período (publicidad, fletes, etc.)">
          {p.expenseByCategory.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Sin gastos registrados en este período.</p>
          ) : (
            <ul className="space-y-3">
              {p.expenseByCategory.map((e) => (
                <li key={e.category}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="font-medium">{e.category}</span>
                    <span className="tabular-nums">{formatCLP(e.amount)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-muted">
                    <div className="h-2 rounded-full bg-chart-2" style={{ width: `${(e.amount / p.expenseTotal) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </ChartCard>
      </div>

      <ChartCard title="Productos más rentables" description="Top 15 por margen bruto en el período">
        {p.topProducts.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">Sin ventas con costo conocido en este período.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Producto</TableHead>
                <TableHead>Marca</TableHead>
                <TableHead className="text-right">Unidades</TableHead>
                <TableHead className="text-right">Ventas</TableHead>
                <TableHead className="text-right">Costo</TableHead>
                <TableHead className="text-right">Margen</TableHead>
                <TableHead className="text-right">%</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {p.topProducts.map((t) => (
                <TableRow key={t.productId}>
                  <TableCell>
                    <Link href={`/inventario/${t.productId}`} className="font-medium hover:underline">
                      {t.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">{t.model}</p>
                  </TableCell>
                  <TableCell className="text-sm">{t.brand}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatNumber(t.units)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCLP(t.revenue)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCLP(t.cost)}</TableCell>
                  <TableCell className={cn("text-right font-medium tabular-nums", t.margin < 0 && "text-status-critical")}>
                    {signedCLP(t.margin)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{marginPct(t.margin, t.revenue)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </ChartCard>

      {p.withoutCostCount > 0 && (
        <ChartCard
          title="Vendidos sin costo conocido"
          description={`${p.withoutCostCount} producto(s) — no entran al margen hasta que tengan una compra registrada`}
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Producto</TableHead>
                <TableHead>Marca</TableHead>
                <TableHead className="text-right">Unidades</TableHead>
                <TableHead className="text-right">Ventas</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {p.withoutCost.map((t) => (
                <TableRow key={t.productId}>
                  <TableCell>
                    <Link href={`/inventario/${t.productId}`} className="font-medium hover:underline">
                      {t.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">{t.model}</p>
                  </TableCell>
                  <TableCell className="text-sm">{t.brand}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatNumber(t.units)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCLP(t.revenue)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </ChartCard>
      )}
    </div>
  );
}
