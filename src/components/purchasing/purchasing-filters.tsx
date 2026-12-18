"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PERIOD_LABEL } from "@/lib/purchasing";

const PRESETS = ["12m", "6m", "year", "all"] as const;

/** URL-driven filters shared by every Compras tab: proveedor + período (preset or custom dates). */
export function PurchasingFilters({
  suppliers,
  showSupplier = true,
  defaultPeriod = "12m",
}: {
  suppliers?: { id: string; name: string }[];
  showSupplier?: boolean;
  defaultPeriod?: "12m" | "all";
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const update = (changes: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v) params.set(k, v);
      else params.delete(k);
    }
    router.push(`${pathname}?${params.toString()}`);
  };

  const custom = !!(searchParams.get("desde") || searchParams.get("hasta"));
  const periodItems: Record<string, string> = Object.fromEntries(
    PRESETS.map((p) => [p, PERIOD_LABEL[p]]),
  );
  if (custom) periodItems.custom = PERIOD_LABEL.custom;

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
      {showSupplier && suppliers && (
        <Select
          items={{ all: "Todos los proveedores", ...Object.fromEntries(suppliers.map((s) => [s.id, s.name])) }}
          value={searchParams.get("proveedor") ?? "all"}
          onValueChange={(v) => update({ proveedor: v === "all" ? null : (v as string) })}
        >
          <SelectTrigger className="w-full sm:w-56">
            <SelectValue placeholder="Proveedor" />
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
      )}

      <Select
        items={periodItems}
        value={custom ? "custom" : (searchParams.get("periodo") ?? defaultPeriod)}
        onValueChange={(v) => {
          if (v === "custom") return;
          update({ periodo: v === defaultPeriod ? null : (v as string), desde: null, hasta: null });
        }}
      >
        <SelectTrigger className="w-full sm:w-48">
          <SelectValue placeholder="Período" />
        </SelectTrigger>
        <SelectContent>
          {PRESETS.map((p) => (
            <SelectItem key={p} value={p}>
              {PERIOD_LABEL[p]}
            </SelectItem>
          ))}
          {custom && <SelectItem value="custom">{PERIOD_LABEL.custom}</SelectItem>}
        </SelectContent>
      </Select>

      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">Desde</span>
        <Input
          type="date"
          className="w-40"
          defaultValue={searchParams.get("desde") ?? ""}
          key={`d-${searchParams.get("desde") ?? ""}`}
          onChange={(e) => update({ desde: e.target.value || null, periodo: null })}
        />
        <span className="text-sm text-muted-foreground">Hasta</span>
        <Input
          type="date"
          className="w-40"
          defaultValue={searchParams.get("hasta") ?? ""}
          key={`h-${searchParams.get("hasta") ?? ""}`}
          onChange={(e) => update({ hasta: e.target.value || null, periodo: null })}
        />
      </div>
    </div>
  );
}
