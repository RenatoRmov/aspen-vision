"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FileUp, Loader2, TriangleAlert, Link2, Link2Off } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCLP } from "@/lib/format";
import { createPurchaseOrder } from "@/server/actions/purchasing";

type Supplier = { id: string; name: string; paymentTermsDays: number | null };

type ParsedRow = {
  model: string;
  description: string;
  barcode: string;
  quantity: number;
  unitCost: number;
  error?: string;
  matched: { id: string; name: string } | null;
};
type PreviewRow = ParsedRow & { selected: boolean };

const today = () => new Date().toISOString().slice(0, 10);

function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function ImportPurchaseOrderDialog({ suppliers }: { suppliers: Supplier[] }) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<PreviewRow[] | null>(null);

  const [supplierId, setSupplierId] = useState("");
  const [reference, setReference] = useState("");
  const [date, setDate] = useState(today());
  const [dueDate, setDueDate] = useState("");
  const [dueTouched, setDueTouched] = useState(false);
  const [taxAmount, setTaxAmount] = useState(0);
  const [notes, setNotes] = useState("");

  const reset = () => {
    setFileName(null);
    setRows(null);
    setParsing(false);
    setSupplierId("");
    setReference("");
    setDate(today());
    setDueDate("");
    setDueTouched(false);
    setTaxAmount(0);
    setNotes("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const supplier = suppliers.find((s) => s.id === supplierId);
  const autoDue = (nextSupplier: Supplier | undefined, nextDate: string) => {
    if (dueTouched) return;
    setDueDate(nextSupplier?.paymentTermsDays != null && nextDate ? addDays(nextDate, nextSupplier.paymentTermsDays) : "");
  };

  const onFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setParsing(true);
    setRows(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/compras/import", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "No se pudo leer el archivo");
      setRows((data.rows as ParsedRow[]).map((r) => ({ ...r, selected: !r.error })));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo leer el archivo");
      setFileName(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } finally {
      setParsing(false);
    }
  };

  const patchRow = (index: number, patch: Partial<PreviewRow>) =>
    setRows((prev) => prev?.map((r, i) => (i === index ? { ...r, ...patch } : r)) ?? prev);

  const selected = useMemo(() => rows?.filter((r) => r.selected && !r.error && r.quantity > 0) ?? [], [rows]);
  const net = selected.reduce((s, r) => s + r.quantity * r.unitCost, 0);
  const units = selected.reduce((s, r) => s + r.quantity, 0);
  const linkedCount = selected.filter((r) => r.matched).length;
  const selectableCount = rows?.filter((r) => !r.error).length ?? 0;
  const allSelected = selectableCount > 0 && selected.length === selectableCount;

  const onConfirm = async () => {
    if (!supplierId) return toast.error("Selecciona el proveedor");
    setSubmitting(true);
    const result = await createPurchaseOrder({
      supplierId,
      reference,
      date: `${date}T00:00:00.000Z`,
      dueDate: dueDate ? `${dueDate}T00:00:00.000Z` : "",
      taxAmount,
      notes,
      items: selected.map((r) => ({
        model: r.model,
        description: r.description,
        barcode: r.barcode,
        quantity: r.quantity,
        unitCost: r.unitCost,
      })),
    });
    setSubmitting(false);
    if (!result.ok) return toast.error(result.error);
    toast.success(`Orden ${result.code} creada · ${result.linked} de ${result.total} líneas vinculadas al inventario`);
    setOpen(false);
    reset();
    router.push(`/compras/ordenes/${result.id}`);
    router.refresh();
  };

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <FileUp className="h-4 w-4" />
        Importar orden de compra
      </Button>

      <Dialog
        open={open}
        onOpenChange={(v) => {
          setOpen(v);
          if (!v) reset();
        }}
      >
        <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-5xl">
          <DialogHeader>
            <DialogTitle>Importar orden de compra</DialogTitle>
            <DialogDescription>
              Sube el Excel que envía el proveedor (columnas Modelo, Cantidad y Precio unitario o Total). Cada línea se
              vincula sola al inventario por código de barras o modelo; revisa y corrige antes de guardar.
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <div className="col-span-2 space-y-2 md:col-span-1">
                <Label>Proveedor</Label>
                <Select
                  items={Object.fromEntries(suppliers.map((s) => [s.id, s.name]))}
                  value={supplierId || null}
                  onValueChange={(v) => {
                    const id = v as string;
                    setSupplierId(id);
                    autoDue(suppliers.find((s) => s.id === id), date);
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Selecciona…" />
                  </SelectTrigger>
                  <SelectContent>
                    {suppliers.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="po-ref">N° factura / referencia</Label>
                <Input id="po-ref" value={reference} onChange={(e) => setReference(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="po-date">Fecha</Label>
                <Input
                  id="po-date"
                  type="date"
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    autoDue(supplier, e.target.value);
                  }}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="po-due">Vencimiento</Label>
                <Input
                  id="po-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => {
                    setDueTouched(true);
                    setDueDate(e.target.value);
                  }}
                />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <input ref={fileInputRef} type="file" accept=".xlsx,.xltx" className="hidden" onChange={onFileChange} />
              <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()} disabled={parsing}>
                {parsing && <Loader2 className="animate-spin" />}
                Seleccionar archivo
              </Button>
              {fileName && <span className="text-sm text-muted-foreground">{fileName}</span>}
            </div>

            {rows && (
              <>
                <p className="text-sm text-muted-foreground">
                  {rows.length} fila(s) leídas · {selected.length} seleccionadas · {linkedCount} vinculadas al inventario
                  {selected.length - linkedCount > 0 && ` · ${selected.length - linkedCount} sin vincular (se guardan igual)`}
                </p>
                <div className="max-h-[40vh] overflow-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-8">
                          <input
                            type="checkbox"
                            checked={allSelected}
                            onChange={() => setRows((prev) => prev?.map((r) => (r.error ? r : { ...r, selected: !allSelected })) ?? prev)}
                            aria-label="Seleccionar todas"
                          />
                        </TableHead>
                        <TableHead>Modelo</TableHead>
                        <TableHead>Descripción</TableHead>
                        <TableHead className="w-24 text-right">Cantidad</TableHead>
                        <TableHead className="w-32 text-right">Costo unit.</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                        <TableHead>Inventario</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((r, index) => (
                        <TableRow key={index} className={r.error ? "opacity-50" : ""}>
                          <TableCell>
                            <input
                              type="checkbox"
                              checked={r.selected}
                              disabled={!!r.error}
                              onChange={() => patchRow(index, { selected: !r.selected })}
                            />
                          </TableCell>
                          <TableCell className="text-sm whitespace-nowrap">
                            {r.error ? (
                              <span className="flex items-center gap-1 text-status-critical">
                                <TriangleAlert className="h-3 w-3" />
                                {r.model} · {r.error}
                              </span>
                            ) : (
                              r.model
                            )}
                          </TableCell>
                          <TableCell className="max-w-48 truncate text-sm text-muted-foreground" title={r.description}>
                            {r.description || "—"}
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              min={1}
                              className="h-7 text-right"
                              disabled={!!r.error}
                              value={r.quantity}
                              onChange={(e) => patchRow(index, { quantity: Math.max(0, Math.trunc(Number(e.target.value)) || 0) })}
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              min={0}
                              className="h-7 text-right"
                              disabled={!!r.error}
                              value={r.unitCost}
                              onChange={(e) => patchRow(index, { unitCost: Math.max(0, Math.round(Number(e.target.value)) || 0) })}
                            />
                          </TableCell>
                          <TableCell className="text-right text-sm tabular-nums">{formatCLP(r.quantity * r.unitCost)}</TableCell>
                          <TableCell className="text-sm">
                            {r.matched ? (
                              <span className="flex items-center gap-1 text-status-good" title={r.matched.name}>
                                <Link2 className="h-3 w-3" />
                                <span className="max-w-32 truncate">{r.matched.name}</span>
                              </span>
                            ) : (
                              <span className="flex items-center gap-1 text-muted-foreground">
                                <Link2Off className="h-3 w-3" />
                                Sin vincular
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="po-tax">IVA de la orden (CLP)</Label>
                    <div className="flex gap-2">
                      <Input
                        id="po-tax"
                        type="number"
                        min={0}
                        className="w-40"
                        value={taxAmount}
                        onChange={(e) => setTaxAmount(Math.max(0, Math.round(Number(e.target.value)) || 0))}
                      />
                      <Button type="button" variant="outline" onClick={() => setTaxAmount(Math.round(net * 0.19))}>
                        Calcular 19%
                      </Button>
                    </div>
                  </div>
                  <dl className="text-right text-sm">
                    <div className="flex justify-end gap-6">
                      <dt className="text-muted-foreground">{units} piezas · Neto</dt>
                      <dd className="w-28 tabular-nums">{formatCLP(net)}</dd>
                    </div>
                    <div className="flex justify-end gap-6">
                      <dt className="text-muted-foreground">IVA</dt>
                      <dd className="w-28 tabular-nums">{formatCLP(taxAmount)}</dd>
                    </div>
                    <div className="flex justify-end gap-6 font-semibold">
                      <dt>Total a pagar</dt>
                      <dd className="w-28 tabular-nums">{formatCLP(net + taxAmount)}</dd>
                    </div>
                  </dl>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="po-notes">Notas</Label>
                  <Input id="po-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
                </div>
              </>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="button" onClick={onConfirm} disabled={submitting || selected.length === 0 || !supplierId}>
              {submitting && <Loader2 className="animate-spin" />}
              Crear orden{selected.length ? ` (${selected.length} líneas)` : ""}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
