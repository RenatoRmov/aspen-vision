import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { PurchasingTabs } from "@/components/purchasing/purchasing-tabs";

export default async function ComprasLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session || !can(session.user.role, "purchasing:manage")) {
    redirect("/");
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Compras y Proveedores</h1>
        <p className="text-sm text-muted-foreground">
          Gestión de compras, proveedores, costos y cuentas por pagar
        </p>
      </div>
      <PurchasingTabs />
      {children}
    </div>
  );
}
