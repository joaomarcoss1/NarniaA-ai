"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { LoaderCircle, Pencil, RefreshCw, Save, Search, X } from "lucide-react";
import { EmptyState, ErrorState, LoadingState } from "./AsyncState";
import { apiFetch } from "@/lib/client-api";

type Row = {
  id: string;
  quantity: number;
  min_quantity: number | null;
  products: {
    id: string;
    name: string;
    flavor: string | null;
    size_label: string | null;
    unit: string;
    default_min_stock: number;
  };
  stock_locations: { id: string; name: string };
};

export function StockTable({ revision = 0, isAdmin = false }: { revision?: number; isAdmin?: boolean }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [filter, setFilter] = useState("");
  const [editing, setEditing] = useState<Row | null>(null);
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setState("loading");
    try {
      const data = await apiFetch<Row[]>("/api/stock?include_zero=true");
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
      `${row.products.name} ${row.products.flavor || ""} ${row.products.size_label || ""} ${row.stock_locations.name}`
        .toLocaleLowerCase("pt-BR")
        .includes(normalized),
    );
  }, [rows, filter]);

  function openEditor(row: Row) {
    setEditing(row);
    setQuantity(String(Number(row.quantity)));
    setReason("");
    setMessage("");
  }

  async function saveBalance(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || busy) return;
    setBusy(true);
    setMessage("");
    try {
      await apiFetch(`/api/stock/${editing.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "x-idempotency-key": crypto.randomUUID(),
        },
        body: JSON.stringify({ quantity: Number(quantity), reason }),
      });
      setEditing(null);
      setMessage("Saldo real atualizado e registrado no histórico do estoque.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível atualizar o saldo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold">Saldos atuais</h2>
          <p className="text-sm text-narnia-500">
            Consulte todos os produtos ativos{isAdmin ? " e corrija diretamente o saldo físico quando necessário" : ""}.
          </p>
        </div>
        <button type="button" className="btn-muted shrink-0" onClick={() => void load()} disabled={state === "loading"}>
          {state === "loading" ? <LoaderCircle className="animate-spin" size={17} /> : <RefreshCw size={17} />}
          Atualizar
        </button>
      </div>

      {message && <div className="rounded-2xl border border-narnia-100 bg-white px-4 py-3 text-sm">{message}</div>}

      <div className="relative max-w-xl">
        <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-narnia-400" size={18} />
        <input
          className="input pl-11"
          placeholder="Buscar produto ou estoque"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        />
      </div>

      {state === "loading" && <LoadingState label="Carregando saldos..." />}
      {state === "error" && <ErrorState message="Os saldos não puderam ser consultados." retry={() => void load()} />}
      {state === "ready" && shown.length === 0 && (
        <EmptyState title={filter ? "Nenhum saldo corresponde à busca." : "Nenhum saldo cadastrado."} />
      )}

      {state === "ready" && shown.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Produto</th>
                <th>Estoque</th>
                <th>Quantidade</th>
                <th>Situação</th>
                {isAdmin && <th>Ação</th>}
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => {
                const min = Number(row.min_quantity ?? row.products.default_min_stock);
                const low = min > 0 && Number(row.quantity) <= min;
                const details = [row.products.flavor, row.products.size_label].filter(Boolean).join(" · ");
                return (
                  <tr key={row.id}>
                    <td className="max-w-[18rem] break-words font-semibold">
                      {row.products.name}
                      {details && <span className="block text-xs font-normal text-narnia-500">{details}</span>}
                    </td>
                    <td className="max-w-[14rem] break-words">{row.stock_locations.name}</td>
                    <td className="whitespace-nowrap font-bold">
                      {Number(row.quantity).toLocaleString("pt-BR")} {row.products.unit}
                    </td>
                    <td>
                      <span className={`badge whitespace-nowrap ${low ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}>
                        {low ? "Estoque baixo" : Number(row.quantity) === 0 ? "Zerado" : "Normal"}
                      </span>
                    </td>
                    {isAdmin && (
                      <td>
                        <button type="button" className="icon-action" onClick={() => openEditor(row)}>
                          <Pencil size={15} />
                          <span>Editar saldo</span>
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-narnia-950/55 p-4 backdrop-blur-sm"
          onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setEditing(null); }}
        >
          <section className="w-full max-w-lg rounded-[2rem] bg-white shadow-2xl">
            <header className="flex items-center justify-between border-b border-narnia-100 p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-narnia-500">Contagem física</p>
                <h2 className="text-xl font-bold">Editar saldo do estoque</h2>
              </div>
              <button type="button" className="rounded-xl p-2 hover:bg-narnia-50" onClick={() => setEditing(null)} disabled={busy}>
                <X size={20} />
              </button>
            </header>
            <form className="space-y-5 p-5 sm:p-7" onSubmit={saveBalance}>
              <div className="rounded-2xl bg-narnia-50 p-4">
                <strong>{editing.products.name}</strong>
                <p className="mt-1 text-sm text-narnia-600">{editing.stock_locations.name}</p>
                <p className="mt-2 text-xs text-narnia-500">
                  Saldo atual: <strong>{Number(editing.quantity).toLocaleString("pt-BR")} {editing.products.unit}</strong>
                </p>
              </div>
              <div>
                <label className="label" htmlFor="stock-real-quantity">Novo saldo real</label>
                <input
                  id="stock-real-quantity"
                  className="input"
                  type="number"
                  min="0"
                  step="0.001"
                  inputMode="decimal"
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                  required
                  autoFocus
                />
              </div>
              <div>
                <label className="label" htmlFor="stock-real-reason">Motivo da correção</label>
                <textarea
                  id="stock-real-reason"
                  className="input min-h-24 py-3"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  minLength={3}
                  maxLength={300}
                  placeholder="Ex.: contagem física realizada no fechamento"
                  required
                />
              </div>
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                O sistema registrará automaticamente a diferença como ajuste de inventário, com saldo anterior, novo saldo, usuário e motivo.
              </div>
              <button className="btn-gold w-full" disabled={busy}>
                {busy ? <LoaderCircle className="animate-spin" size={17} /> : <Save size={17} />}
                Salvar novo saldo
              </button>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}
