"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { createSupplier, updateSupplier, setSupplierActive, deleteSupplier } from "@/server/actions/purchasing";

export type SupplierFormValues = {
  name: string;
  rut: string;
  contactName: string;
  email: string;
  phone: string;
  paymentTermsDays: string;
  notes: string;
};

const EMPTY: SupplierFormValues = {
  name: "",
  rut: "",
  contactName: "",
  email: "",
  phone: "",
  paymentTermsDays: "",
  notes: "",
};

function SupplierFormDialog({
  open,
  onOpenChange,
  supplierId,
  initial,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  supplierId?: string;
  initial?: SupplierFormValues;
}) {
  const router = useRouter();
  const isEdit = !!supplierId;
  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<SupplierFormValues>({ defaultValues: initial ?? EMPTY });

  useEffect(() => {
    if (open) reset(initial ?? EMPTY);
  }, [open, initial, reset]);

  const onSubmit = async (values: SupplierFormValues) => {
    const result = isEdit ? await updateSupplier(supplierId, values) : await createSupplier(values);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(isEdit ? "Proveedor actualizado" : "Proveedor creado");
    onOpenChange(false);
    router.refresh();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar proveedor" : "Nuevo proveedor"}</DialogTitle>
          <DialogDescription>Datos del proveedor al que le compras mercadería o servicios.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="sup-name">Nombre</Label>
            <Input id="sup-name" placeholder="Ej. Mormaii" {...register("name", { required: true })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="sup-rut">RUT</Label>
              <Input id="sup-rut" {...register("rut")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sup-terms">Plazo de pago (días)</Label>
              <Input id="sup-terms" type="number" min={0} {...register("paymentTermsDays")} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="sup-contact">Contacto</Label>
              <Input id="sup-contact" {...register("contactName")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sup-phone">Teléfono</Label>
              <Input id="sup-phone" {...register("phone")} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="sup-email">Correo</Label>
            <Input id="sup-email" type="email" {...register("email")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="sup-notes">Notas</Label>
            <Textarea id="sup-notes" rows={2} {...register("notes")} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="animate-spin" />}
              {isEdit ? "Guardar cambios" : "Crear proveedor"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AddSupplierButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" />
        Nuevo proveedor
      </Button>
      <SupplierFormDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

export function SupplierRowActions({
  supplier,
}: {
  supplier: { id: string; active: boolean; name: string } & Partial<Record<keyof SupplierFormValues, string | number | null>>;
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const initial: SupplierFormValues = {
    name: supplier.name,
    rut: supplier.rut?.toString() ?? "",
    contactName: supplier.contactName?.toString() ?? "",
    email: supplier.email?.toString() ?? "",
    phone: supplier.phone?.toString() ?? "",
    paymentTermsDays: supplier.paymentTermsDays?.toString() ?? "",
    notes: supplier.notes?.toString() ?? "",
  };

  const toggleActive = async () => {
    setBusy(true);
    const result = await setSupplierActive(supplier.id, !supplier.active);
    setBusy(false);
    if (!result.ok) return toast.error(result.error);
    toast.success(supplier.active ? "Proveedor desactivado" : "Proveedor activado");
    router.refresh();
  };

  const onDelete = async () => {
    setBusy(true);
    const result = await deleteSupplier(supplier.id);
    setBusy(false);
    if (!result.ok) return toast.error(result.error);
    toast.success("Proveedor eliminado");
    setDeleteOpen(false);
    router.refresh();
  };

  return (
    <div className="flex items-center justify-end gap-1">
      <Button variant="ghost" size="sm" onClick={toggleActive} disabled={busy}>
        {supplier.active ? "Desactivar" : "Activar"}
      </Button>
      <Button variant="ghost" size="icon-sm" title="Editar proveedor" onClick={() => setEditOpen(true)}>
        <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
      </Button>
      <Button variant="ghost" size="icon-sm" title="Eliminar proveedor" onClick={() => setDeleteOpen(true)}>
        <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
      </Button>
      <SupplierFormDialog open={editOpen} onOpenChange={setEditOpen} supplierId={supplier.id} initial={initial} />
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar a {supplier.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Solo se puede eliminar un proveedor sin órdenes ni gastos registrados; si ya tiene historial,
              desactívalo.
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
