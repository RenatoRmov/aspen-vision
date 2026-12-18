"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Link2, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { deletePurchaseOrder, relinkPurchaseOrderItems } from "@/server/actions/purchasing";

export function RelinkItemsButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const onClick = async () => {
    setLoading(true);
    const result = await relinkPurchaseOrderItems(orderId);
    setLoading(false);
    if (!result.ok) return toast.error(result.error);
    if (result.linked > 0) toast.success(`${result.linked} línea(s) vinculadas al inventario`);
    else toast.info("No se encontró ningún producto nuevo para vincular");
    router.refresh();
  };

  return (
    <Button variant="outline" size="sm" onClick={onClick} disabled={loading}>
      {loading ? <Loader2 className="animate-spin" /> : <Link2 className="h-4 w-4" />}
      Vincular pendientes
    </Button>
  );
}

export function DeleteOrderButton({ orderId, code }: { orderId: string; code: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const onDelete = async () => {
    setLoading(true);
    const result = await deletePurchaseOrder(orderId);
    if (!result.ok) {
      setLoading(false);
      return toast.error(result.error);
    }
    toast.success("Orden eliminada");
    router.push("/compras/ordenes");
    router.refresh();
  };

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <Button variant="destructive" onClick={() => setOpen(true)}>
        <Trash2 className="h-4 w-4" />
        Eliminar orden
      </Button>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Eliminar la orden {code}?</AlertDialogTitle>
          <AlertDialogDescription>
            Se eliminará con sus líneas y pagos registrados, y dejará de contar en costos y rentabilidad. No afecta
            el inventario. Esta acción no se puede deshacer.
          </AlertDialogDescription>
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
