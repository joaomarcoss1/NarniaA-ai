"use client";

import Link from "next/link";
import { AlertTriangle, Boxes } from "lucide-react";
import { DataList } from "@/components/DataList";

type Alert = {
  id: string;
  current_quantity: number;
  min_quantity: number;
  opened_at: string;
  products: { id: string; name: string; flavor: string | null; size_label: string | null };
  stock_locations: { id: string; name: string };
};

export default function AlertsPage() {
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-narnia-500">Inventário</p>
          <h1 className="text-2xl font-bold">Alertas de estoque</h1>
          <p className="mt-1 text-sm text-narnia-500">Priorize os produtos com menor cobertura em relação ao mínimo definido.</p>
        </div>
        <Link className="btn-muted" href="/estoques"><Boxes size={18} /> Abrir estoques</Link>
      </header>
      <DataList<Alert>
        endpoint="/api/alerts"
        empty="Nenhum alerta aberto. Os estoques estão em dia."
        render={(alert) => {
          const ratio = alert.min_quantity > 0 ? alert.current_quantity / alert.min_quantity : 1;
          const critical = ratio <= 0.5;
          return (
            <article key={alert.id} className={`card border-l-4 p-4 ${critical ? "border-l-red-500" : "border-l-narnia-gold"}`}>
              <div className="flex items-start gap-3">
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${critical ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"}`}><AlertTriangle size={20} /></span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><strong>{alert.products.name}</strong>{critical && <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-700">Crítico</span>}</div>
                  <p className="mt-1 text-sm text-narnia-600">{alert.current_quantity} unidade(s) em <strong>{alert.stock_locations.name}</strong>. Mínimo definido: {alert.min_quantity}.</p>
                  {(alert.products.flavor || alert.products.size_label) && <p className="mt-1 text-xs text-narnia-500">{[alert.products.flavor, alert.products.size_label].filter(Boolean).join(" · ")}</p>}
                </div>
              </div>
            </article>
          );
        }}
      />
    </div>
  );
}
