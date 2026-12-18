"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Loader2, Plus, Trash2 } from "lucide-react";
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
import { PAYMENT_METHODS } from "@/lib/collections";
import { formatCLP } from "@/lib/format";
import { createSupplierPayment, deleteSupplierPayment } from "@/server/actions/purchasing";

type FormValues = { date: string; amount: number; method: string; note: string };

/** Registers a payment we made against one purchase order or one expense. */
export function AddPaymentButton({
  target,
  saldo,
  label = "Registrar pago",
  size = "default",
}: {
  target: { purchaseOrderId: string } | { expenseId: string };
  saldo: number;
  label?: string;
  size?: "default" | "sm";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const empty = (): FormValues => ({
    date: new Date().toISOString().slice(0, 10),
    amount: Math.max(saldo, 0),
    method: "Transferencia",
    note: "",
  });
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { isSubmitting },
  } = useForm<FormValues>({ defaultValues: empty() });
  const method = watch("method");

  useEffect(() => {
    if (open) reset(empty());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const onSubmit = async (values: FormValues) => {
    const result = await createSupplierPayment({
      ...target,
      date: `${values.date}T00:00:00.000Z`,
      amount: Number(values.amount),
      method: values.method,
      note: values.note,
    });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("Pago registrado");
    setOpen(false);
    router.refresh();
  };

  return (
    <>
      <Button size={size} onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" />
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Registrar pago</DialogTitle>
            <DialogDescription>Saldo pendiente actual: {formatCLP(Math.max(saldo, 0))}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="pay-date">Fecha</Label>
                <Input id="pay-date" type="date" {...register("date", { required: true })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="pay-amount">Monto</Label>
                <Input id="pay-amount" type="number" min={1} {...register("amount", { required: true, valueAsNumber: true })} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Método de pago</Label>
              <Select items={Object.fromEntries(PAYMENT_METHODS.map((m) => [m, m]))} value={method} onValueChange={(v) => setValue("method", v as string)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHODS.map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="pay-note">Nota</Label>
              <Input id="pay-note" {...register("note")} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="animate-spin" />}
                Registrar pago
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function DeletePaymentButton({ paymentId }: { paymentId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const onDelete = async () => {
    setLoading(true);
    const result = await deleteSupplierPayment(paymentId);
    setLoading(false);
    if (!result.ok) return toast.error(result.error);
    toast.success("Pago eliminado");
    setOpen(false);
    router.refresh();
  };

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <Button variant="ghost" size="icon-sm" title="Eliminar pago" onClick={() => setOpen(true)}>
        <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
      </Button>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Eliminar este pago?</AlertDialogTitle>
          <AlertDialogDescription>El saldo pendiente volverá a aumentar por este monto.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <Button variant="destructive" onClick={onDelete} disabled={loading}>
            {loading && <Loader2 className="animate-spin" />}
            Sí, eliminar
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
