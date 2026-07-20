"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { LoaderCircle, RefreshCw, Search } from "lucide-react";
import { EmptyState, ErrorState, LoadingState } from "./AsyncState";
import { apiFetch } from "@/lib/client-api";

type Row = {
  id: string;
  quantity: number;
  min_quantity: number | null;
  products: { id: string; name: string; unit: string; default_min_stock: number };
  stock_locations: { id: string; name: string };
};

export function StockTable({ revision = 0 }: { revision?: number }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [filter, setFilter] = useState("");

  const load = useCallback(async () => {
    setState("loading");
    try {
      const data = await apiFetch<Row[]>("/api/stock");
      setRows(Array.isArray(data) ? data : []);
      setState("ready");
    } catch {
      setState("error");
    }
  }, []);

  useEffect(() => { void load(); }, [load, revision]);

  const shown = useMemo(() => {
    const normalized = filter.trim().toLocaleLowerCase("pt-BR");
    if (!normalized) return rows;
    return rows.filter((row) =>
      `${row.products.name} ${row.stock_locations.name}`.toLocaleLowerCase("pt-BR").includes(normalized),
    );
  }, [rows, filter]);

  return (
    <section className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold">Saldos atuais</h2>
          <p className="text-sm text-narnia-500">Produtos com movimentação aparecem nesta lista.</p>
        </div>
        <button type="button" className="btn-muted shrink-0" onClick={() => void load()} disabled={state === "loading"}>
          {state === "loading" ? <LoaderCircle className="animate-spin" size={17} /> : <RefreshCw size={17} />}
          Atualizar
        </button>
      </div>

      <div className="relative max-w-xl">
        <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-narnia-400" size={18} />
        <input className="input pl-11" placeholder="Buscar produto ou estoque" value={filter} onChange={(event) => setFilter(event.target.value)} />
      </div>

      {state === "loading" && <LoadingState label="Carregando saldos..." />}
      {state === "error" && <ErrorState message="Os saldos não puderam ser consultados." retry={() => void load()} />}
      {state === "ready" && shown.length === 0 && <EmptyState title={filter ? "Nenhum saldo corresponde à busca." : "Nenhum saldo cadastrado."} />}

      {state === "ready" && shown.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Produto</th><th>Estoque</th><th>Quantidade</th><th>Situação</th></tr></thead>
            <tbody>
              {shown.map((row) => {
                const min = Number(row.min_quantity ?? row.products.default_min_stock);
                const low = Number(row.quantity) <= min;
                return (
                  <tr key={row.id}>
                    <td className="max-w-[18rem] break-words font-semibold">{row.products.name}</td>
                    <td className="max-w-[14rem] break-words">{row.stock_locations.name}</td>
                    <td className="whitespace-nowrap">{Number(row.quantity).toLocaleString("pt-BR")} {row.products.unit}</td>
                    <td><span className={`badge whitespace-nowrap ${low ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}>{low ? "Estoque baixo" : "Normal"}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
