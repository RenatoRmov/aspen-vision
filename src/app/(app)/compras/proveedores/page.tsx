import { getSuppliers } from "@/server/queries/purchasing";
import { formatCLP } from "@/lib/format";
import { PageHeader } from "@/components/shared/page-header";
import { AddSupplierButton, SupplierRowActions } from "@/components/purchasing/supplier-dialogs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Building2 } from "lucide-react";

export default async function ProveedoresPage() {
  const suppliers = await getSuppliers();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Proveedores"
        description={`${suppliers.length} proveedor(es) registrados`}
        actions={<AddSupplierButton />}
      />

      {suppliers.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed py-20 text-center">
          <Building2 className="h-8 w-8 text-muted-foreground" />
          <p className="font-medium">Aún no hay proveedores</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Crea al menos uno (por ejemplo Mormaii) para poder importar órdenes de compra.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Proveedor</TableHead>
                <TableHead>Contacto</TableHead>
                <TableHead className="text-right">Plazo</TableHead>
                <TableHead className="text-right">Órdenes</TableHead>
                <TableHead className="text-right">Total comprado</TableHead>
                <TableHead className="text-right">Deuda pendiente</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {suppliers.map((s) => (
                <TableRow key={s.id} className={s.active ? "" : "opacity-60"}>
                  <TableCell>
                    <p className="font-medium">
                      {s.name}
                      {!s.active && (
                        <span className="ml-2 rounded-full bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                          Inactivo
                        </span>
                      )}
                    </p>
                    {s.rut && <p className="text-xs text-muted-foreground">{s.rut}</p>}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {[s.contactName, s.email, s.phone].filter(Boolean).join(" · ") || "—"}
                  </TableCell>
                  <TableCell className="text-right text-sm tabular-nums">
                    {s.paymentTermsDays != null ? `${s.paymentTermsDays} días` : "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{s.orderCount}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatCLP(s.purchased)}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{formatCLP(s.pending)}</TableCell>
                  <TableCell>
                    <SupplierRowActions supplier={s} />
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
