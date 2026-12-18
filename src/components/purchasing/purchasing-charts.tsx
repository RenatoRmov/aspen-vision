"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { formatCLP } from "@/lib/format";

const compactCLP = (v: number) =>
  Math.abs(v) >= 1_000_000 ? `$${Math.round(v / 1_000_000)}M` : Math.abs(v) >= 1000 ? `$${Math.round(v / 1000)}K` : `$${v}`;

export function PurchasesTrendChart({ data }: { data: { label: string; amount: number }[] }) {
  if (!data.some((d) => d.amount > 0)) {
    return (
      <div className="flex h-56 items-center justify-center text-sm text-muted-foreground">
        Sin compras registradas en los últimos 12 meses.
      </div>
    );
  }
  return (
    <ResponsiveContainer width="100%" height={230}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={48}
          tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
          tickFormatter={compactCLP}
        />
        <Tooltip
          cursor={{ fill: "var(--muted)" }}
          contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }}
          formatter={(value) => [formatCLP(Number(value)), "Comprado"]}
        />
        <Bar dataKey="amount" fill="var(--chart-2)" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

const ESTADO_SLICES = [
  { key: "PAGADA", label: "Pagadas", color: "var(--status-good)" },
  { key: "PARCIAL", label: "Parciales", color: "var(--status-warning)" },
  { key: "PENDIENTE", label: "Pendientes", color: "var(--status-critical)" },
] as const;

export function OrdersStatusDonut({
  counts,
}: {
  counts: Record<"PAGADA" | "PARCIAL" | "PENDIENTE", number>;
}) {
  const total = counts.PAGADA + counts.PARCIAL + counts.PENDIENTE;
  if (total === 0) {
    return <div className="flex h-44 items-center justify-center text-sm text-muted-foreground">Sin órdenes de compra.</div>;
  }
  return (
    <div className="flex items-center gap-4">
      <div className="relative h-40 w-40 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={ESTADO_SLICES.map((s) => ({ name: s.label, value: counts[s.key] }))}
              dataKey="value"
              innerRadius={48}
              outerRadius={72}
              paddingAngle={2}
              stroke="none"
            >
              {ESTADO_SLICES.map((s) => (
                <Cell key={s.key} fill={s.color} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold tabular-nums">{total}</span>
          <span className="text-xs text-muted-foreground">órdenes</span>
        </div>
      </div>
      <ul className="space-y-1.5 text-sm">
        {ESTADO_SLICES.map((s) => (
          <li key={s.key} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
            <span className="text-muted-foreground">{s.label}</span>
            <span className="ml-auto pl-4 tabular-nums">
              {counts[s.key]} ({Math.round((counts[s.key] / total) * 100)}%)
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
