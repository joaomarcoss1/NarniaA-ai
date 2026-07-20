"use client";

import Link from "next/link";
import { MapPin, PackageCheck, Plus } from "lucide-react";
import { DataList } from "@/components/DataList";
import { ShareReceiptButton } from "@/components/ShareReceiptButton";
import { money, dateTime } from "@/lib/format";

type Sale = {
  id: string;
  net_amount: number;
  sold_at: string;
  payment_method: string;
  status: string;
  customer_name?: string | null;
  fulfillment_type?: "pickup" | "delivery";
  stock_locations: { name: string };
  app_users: { display_name: string };
  sale_items?: Array<{ quantity: number; products?: { name: string } }>;
};

const paymentLabels: Record<string, string> = {
  pix: "Pix",
  cash: "Dinheiro",
  debit: "Débito",
  credit: "Crédito",
  other: "Outro",
};

export default function SalesPage() {
  return (
    <div>
      <div className="mb-6 flex items-center justify-between gap-3">
        <div>
          <p className="text-sm text-narnia-500">Operações</p>
          <h1 className="text-2xl font-bold">Vendas</h1>
          <p className="mt-1 hidden text-sm text-narnia-600 sm:block">Consulte pedidos e compartilhe comprovantes em PDF.</p>
        </div>
        <Link className="btn-gold shrink-0" href="/vendas/nova"><Plus size={18} /> Nova venda</Link>
      </div>

      <DataList<Sale>
        endpoint="/api/sales"
        empty="Nenhuma venda registrada ainda."
        render={(sale) => (
          <article key={sale.id} className="card overflow-hidden">
            <div className="grid gap-4 p-4 sm:grid-cols-[1fr_auto] sm:items-center sm:p-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="truncate">{sale.customer_name || "Consumidor"}</strong>
                  <span className="badge bg-narnia-100 text-narnia-700">
                    {sale.fulfillment_type === "delivery"
                      ? <><MapPin size={12} className="mr-1" /> Entrega</>
                      : <><PackageCheck size={12} className="mr-1" /> Retirada</>}
                  </span>
                  {sale.status !== "completed" && <span className="badge bg-red-50 text-red-700">{sale.status}</span>}
                </div>
                <p className="mt-1 text-xs text-narnia-500">
                  #{sale.id.slice(0, 8).toUpperCase()} • {dateTime(sale.sold_at)}
                </p>
                <p className="mt-1 text-xs text-narnia-500">
                  {sale.stock_locations?.name} • {sale.app_users?.display_name}
                </p>
                {!!sale.sale_items?.length && (
                  <p className="mt-2 line-clamp-1 text-xs text-narnia-600">
                    {sale.sale_items.map((item) => `${Number(item.quantity).toLocaleString("pt-BR")}× ${item.products?.name || "Produto"}`).join(", ")}
                  </p>
                )}
              </div>
              <div className="flex items-center justify-between gap-4 border-t border-narnia-100 pt-4 sm:block sm:border-0 sm:pt-0 sm:text-right">
                <div>
                  <div className="text-xl font-black text-narnia-900">{money(sale.net_amount)}</div>
                  <div className="text-xs font-bold uppercase tracking-wider text-narnia-500">{paymentLabels[sale.payment_method] || sale.payment_method}</div>
                </div>
                {sale.status === "completed" && (
                  <div className="mt-0 sm:mt-3">
                    <ShareReceiptButton saleId={sale.id} customerName={sale.customer_name} compact />
                  </div>
                )}
              </div>
            </div>
          </article>
        )}
      />
    </div>
  );
}
