"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { EstadoMultiSelect } from "@/components/collections/estado-multi-select";
import { parseEstadoParam, type CollectionEstado } from "@/lib/collections";
import { EXPENSE_CATEGORIES } from "@/lib/purchasing";
import { createExpense, updateExpense, deleteExpense } from "@/server/actions/purchasing";
import { AddPaymentButton } from "@/components/purchasing/payment-dialogs";

type SupplierOption = { id: string; name: string };

export type ExpenseFormValues = {
  category: string;
  description: string;
  supplierId: string;
  date: string;
  dueDate: string;
  amount: number;
  notes: string;
};

const today = () => new Date().toISOString().slice(0, 10);
const emptyExpense = (): ExpenseFormValues => ({
  category: "Publicidad",
  description: "",
  supplierId: "",
  date: today(),
  dueDate: "",
  amount: 0,
  notes: "",
});

function ExpenseFormDialog({
  open,
  onOpenChange,
  suppliers,
  expenseId,
  initial,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  suppliers: SupplierOption[];
  expenseId?: string;
  initial?: ExpenseFormValues;
}) {
  const router = useRouter();
  const isEdit = !!expenseId;
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { isSubmitting },
  } = useForm<ExpenseFormValues>({ defaultValues: initial ?? emptyExpense() });
  const category = watch("category");
  const supplierId = watch("supplierId");

  useEffect(() => {
    if (open) reset(initial ?? emptyExpense());
  }, [open, initial, reset]);

  const onSubmit = async (values: ExpenseFormValues) => {
    const payload = {
      category: values.category,
      description: values.description,
      supplierId: values.supplierId,
      date: `${values.date}T00:00:00.000Z`,
      dueDate: values.dueDate ? `${values.dueDate}T00:00:00.000Z` : "",
      amount: Number(values.amount),
      notes: values.notes,
    };
    const result = isEdit ? await updateExpense(expenseId, payload) : await createExpense(payload);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(isEdit ? "Cuenta por pagar actualizada" : "Cuenta por pagar registrada");
    onOpenChange(false);
    router.refresh();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar cuenta por pagar" : "Nueva cuenta por pagar"}</DialogTitle>
          <DialogDescription>
            Gastos que no son mercadería: publicidad, fletes, arriendo, etc. Cuentan como costo en Rentabilidad.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Categoría</Label>
              <Select
                items={Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c, c]))}
                value={category}
                onValueChange={(v) => setValue("category", v as string)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EXPENSE_CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Proveedor (opcional)</Label>
              <Select
                items={{ none: "Sin proveedor", ...Object.fromEntries(suppliers.map((s) => [s.id, s.name])) }}
                value={supplierId || "none"}
                onValueChange={(v) => setValue("supplierId", v === "none" ? "" : (v as string))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin proveedor</SelectItem>
                  {suppliers.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="exp-desc">Descripción</Label>
            <Input id="exp-desc" placeholder="Ej. Campaña Meta Ads diciembre" {...register("description", { required: true })} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-2">
              <Label htmlFor="exp-date">Fecha</Label>
              <Input id="exp-date" type="date" {...register("date", { required: true })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="exp-due">Vencimiento</Label>
              <Input id="exp-due" type="date" {...register("dueDate")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="exp-amount">Monto (CLP)</Label>
              <Input id="exp-amount" type="number" min={1} {...register("amount", { required: true, valueAsNumber: true })} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="exp-notes">Notas</Label>
            <Input id="exp-notes" {...register("notes")} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="animate-spin" />}
              {isEdit ? "Guardar cambios" : "Registrar"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AddExpenseButton({ suppliers }: { suppliers: SupplierOption[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" />
        Nueva cuenta por pagar
      </Button>
      <ExpenseFormDialog open={open} onOpenChange={setOpen} suppliers={suppliers} />
    </>
  );
}

export function ExpenseRowActions({
  expense,
  suppliers,
}: {
  expense: {
    id: string;
    saldo: number;
    category: string;
    description: string;
    supplierId: string | null;
    date: Date;
    dueDate: Date | null;
    total: number;
    notes: string | null;
  };
  suppliers: SupplierOption[];
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const initial: ExpenseFormValues = {
    category: expense.category,
    description: expense.description,
    supplierId: expense.supplierId ?? "",
    date: expense.date.toISOString().slice(0, 10),
    dueDate: expense.dueDate ? expense.dueDate.toISOString().slice(0, 10) : "",
    amount: expense.total,
    notes: expense.notes ?? "",
  };

  const onDelete = async () => {
    setBusy(true);
    const result = await deleteExpense(expense.id);
    setBusy(false);
    if (!result.ok) return toast.error(result.error);
    toast.success("Cuenta por pagar eliminada");
    setDeleteOpen(false);
    router.refresh();
  };

  return (
    <div className="flex items-center justify-end gap-1">
      {expense.saldo > 0 && (
        <AddPaymentButton target={{ expenseId: expense.id }} saldo={expense.saldo} label="Pagar" size="sm" />
      )}
      <Button variant="ghost" size="icon-sm" title="Editar" onClick={() => setEditOpen(true)}>
        <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
      </Button>
      <Button variant="ghost" size="icon-sm" title="Eliminar" onClick={() => setDeleteOpen(true)}>
        <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
      </Button>
      <ExpenseFormDialog open={editOpen} onOpenChange={setEditOpen} suppliers={suppliers} expenseId={expense.id} initial={initial} />
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar esta cuenta por pagar?</AlertDialogTitle>
            <AlertDialogDescription>
              Se elimina junto con sus pagos registrados y deja de contar como gasto en Rentabilidad.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <Button variant="destructive" onClick={onDelete} disabled={busy}>
              {busy && <Loader2 className="animate-spin" />}
              Sí, eliminar
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

const KIND_LABEL: Record<string, string> = { all: "Todas", OC: "Órdenes de compra", GASTO: "Otros gastos" };

export function PayablesFilters({ suppliers }: { suppliers: SupplierOption[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const update = (key: string, value: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    router.push(`${pathname}?${params.toString()}`);
  };
  const estado = parseEstadoParam(searchParams.get("estado"));

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
      <EstadoMultiSelect value={estado} onChange={(next: CollectionEstado[]) => update("estado", next.length ? next.join(",") : null)} />
      <Select
        items={KIND_LABEL}
        value={searchParams.get("tipo") ?? "all"}
        onValueChange={(v) => update("tipo", v === "all" ? null : (v as string))}
      >
        <SelectTrigger className="w-full sm:w-52">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Object.entries(KIND_LABEL).map(([k, label]) => (
            <SelectItem key={k} value={k}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        items={{ all: "Todos los proveedores", ...Object.fromEntries(suppliers.map((s) => [s.id, s.name])) }}
        value={searchParams.get("proveedor") ?? "all"}
        onValueChange={(v) => update("proveedor", v === "all" ? null : (v as string))}
      >
        <SelectTrigger className="w-full sm:w-56">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Todos los proveedores</SelectItem>
          {suppliers.map((s) => (
            <SelectItem key={s.id} value={s.id}>
              {s.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
