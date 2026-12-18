"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  House,
  ShoppingCart,
  Building2,
  CreditCard,
  Layers,
  ChartNoAxesCombined,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const TABS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/compras", label: "Resumen", icon: House },
  { href: "/compras/ordenes", label: "Órdenes de Compra", icon: ShoppingCart },
  { href: "/compras/proveedores", label: "Proveedores", icon: Building2 },
  { href: "/compras/cuentas-por-pagar", label: "Cuentas por Pagar", icon: CreditCard },
  { href: "/compras/costos", label: "Costos", icon: Layers },
  { href: "/compras/rentabilidad", label: "Rentabilidad", icon: ChartNoAxesCombined },
];

export function PurchasingTabs() {
  const pathname = usePathname();
  return (
    <nav className="flex flex-wrap gap-2">
      {TABS.map(({ href, label, icon: Icon }) => {
        const active = href === "/compras" ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "border-primary/40 bg-accent text-accent-foreground shadow-sm"
                : "bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
