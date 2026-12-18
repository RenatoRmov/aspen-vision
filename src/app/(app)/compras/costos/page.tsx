import Link from "next/link";
import { Boxes, Wallet, Layers } from "lucide-react";
import { getProfitability, getProductCosts } from "@/server/queries/purchasing";
import { resolvePeriod } from "@/lib/purchasing";
import { formatCLP, formatNumber } from "@/lib/format";
import { StatCard } from "@/components/dashboard/stat-card";
import { ChartCard } from "@/components/dashboard/chart-card";
import { PurchasingFilters } from "@/components/purchasing/purchasing-filters";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default async function CostosPage({ searchParams }: PageProps<"/compras/costos">) {
  const sp = await searchParams;
  const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const period = resolvePeriod(str(sp.periodo), str(sp.desde), str(sp.hasta));
  const [p, productCosts] = await Promise.all([getProfitability(period.from, period.to), getProductCosts()]);

  return (
    <div className="space-y-6">
      <PurchasingFilters showSupplier={false} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Compras de mercadería" value={formatCLP(p.purchasesNet)} icon={Boxes} hint="Órdenes del período, neto sin IVA" />
        <StatCard label="Otros gastos" value={formatCLP(p.expenseTotal)} icon={Wallet} hint="Publicidad, fletes, arriendo…" />
        <StatCard label="Costo total del período" value={formatCLP(p.purchasesNet + p.expenseTotal)} icon={Layers} hint="Mercadería + gastos" />
      </div>

      <ChartCard
        title="Costo unitario por producto"
        description={`Costo promedio ponderado de todas las compras registradas · ${p.productsWithCost} producto(s) con costo`}
      >
        {productCosts.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            Aún no hay costos: importa una orden de compra en la pestaña Órdenes de Compra.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Producto</TableHead>
                <TableHead>Marca</TableHead>
                <TableHead className="text-right">Unidades compradas</TableHead>
                <TableHead className="text-right">Stock actual</TableHead>
                <TableHead className="text-right">Costo promedio</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {productCosts.slice(0, 100).map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <Link href={`/inventario/${c.id}`} className="font-medium hover:underline">
                      {c.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">{c.model}</p>
                  </TableCell>
                  <TableCell className="text-sm">{c.brand}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatNumber(c.qty)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatNumber(c.stock)}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{formatCLP(c.avgCost)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {productCosts.length > 100 && (
          <p className="mt-3 text-xs text-muted-foreground">Mostrando los 100 productos con más unidades compradas.</p>
        )}
      </ChartCard>
    </div>
  );
}
