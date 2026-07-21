"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Ban, Eye, Filter, MapPin, PackageCheck, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { apiFetch } from "@/lib/client-api";
import { dateTime, money } from "@/lib/format";
import { ShareReceiptButton } from "./ShareReceiptButton";
import { EmptyState, ErrorState, LoadingState } from "./AsyncState";
import { ManagedSale, SaleEditModal } from "./SaleEditModal";

const paymentLabels: Record<string, string> = {
  pix: "Pix",
  cash: "Dinheiro",
  debit: "Débito",
  credit: "Crédito",
  other: "Outro",
};

export function SalesManager({ isAdmin }: { isAdmin: boolean }) {
  const [sales, setSales] = useState<ManagedSale[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [payment, setPayment] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [selected, setSelected] = useState<ManagedSale | null>(null);
  const [editing, setEditing] = useState<ManagedSale | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setState("loading");
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (status) params.set("status", status);
    if (payment) params.set("payment_method", payment);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    try {
      setSales(await apiFetch<ManagedSale[]>(`/api/sales?${params}`));
      setState("ready");
    } catch {
      setState("error");
    }
  }, [search, status, payment, from, to]);

  useEffect(() => { void load(); }, [load]);

  const total = useMemo(
    () => sales.filter((sale) => sale.status === "completed" && !sale.is_deleted).reduce((sum, sale) => sum + Number(sale.net_amount), 0),
    [sales],
  );

  async function cancelSale(sale: ManagedSale) {
    const reason = window.prompt(`Informe o motivo do cancelamento da venda #${sale.id.slice(0, 8).toUpperCase()}:`);
    if (!reason) return;
    setBusy(true);
    setMessage("");
    try {
      await apiFetch(`/api/sales/${sale.id}/cancel`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      setSelected(null);
      setMessage("Venda cancelada e estoque devolvido com sucesso.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível cancelar a venda.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteSale(sale: ManagedSale) {
    const reason = window.prompt(
      `Informe o motivo da EXCLUSÃO da venda #${sale.id.slice(0, 8).toUpperCase()}.\n\nA venda sairá das listas e relatórios normais, mas permanecerá na auditoria.`,
    );
    if (!reason) return;
    if (!window.confirm("Confirmar exclusão deste lançamento? O estoque será estornado se a venda ainda estiver concluída.")) return;

    setBusy(true);
    setMessage("");
    try {
      await apiFetch(`/api/sales/${sale.id}`, {
        method: "DELETE",
        headers: {
          "content-type": "application/json",
          "x-idempotency-key": crypto.randomUUID(),
        },
        body: JSON.stringify({ reason }),
      });
      setSelected(null);
      setMessage("Venda excluída com segurança. O lançamento foi removido dos relatórios e preservado na auditoria.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível excluir a venda.");
    } finally {
      setBusy(false);
    }
  }

  function statusBadge(sale: ManagedSale) {
    if (sale.is_deleted) return <span className="badge bg-slate-100 text-slate-700">Excluída</span>;
    if (sale.status === "cancelled") return <span className="badge bg-red-50 text-red-700">Cancelada</span>;
    return <span className="badge bg-emerald-50 text-emerald-700">Concluída</span>;
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-narnia-500">Operações</p>
          <h1 className="text-2xl font-bold">Vendas</h1>
          <p className="mt-1 text-sm text-narnia-600">Consulte, edite, cancele, exclua lançamentos incorretos e compartilhe comprovantes.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="card hidden px-5 py-3 sm:block">
            <span className="block text-xs text-narnia-500">Total exibido</span>
            <strong className="text-lg">{money(total)}</strong>
          </div>
          <Link className="btn-gold" href="/vendas/nova"><Plus size={18} />Nova venda</Link>
        </div>
      </header>

      {message && <div className="rounded-2xl border border-narnia-100 bg-white px-4 py-3 text-sm">{message}</div>}

      <section className="card p-4">
        <div className="grid gap-3 lg:grid-cols-[1fr_150px_150px_145px_145px_auto]">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-narnia-400" size={18} />
            <input className="input pl-11" placeholder="Buscar cliente" value={search} onChange={(event) => setSearch(event.target.value)} />
          </div>
          <select className="input" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">Ativas e canceladas</option>
            <option value="completed">Concluídas</option>
            <option value="cancelled">Canceladas</option>
            {isAdmin && <option value="deleted">Excluídas</option>}
          </select>
          <select className="input" value={payment} onChange={(event) => setPayment(event.target.value)}>
            <option value="">Pagamentos</option>
            {Object.entries(paymentLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <input className="input" type="date" aria-label="Data inicial" value={from} onChange={(event) => setFrom(event.target.value)} />
          <input className="input" type="date" aria-label="Data final" value={to} onChange={(event) => setTo(event.target.value)} />
          <button className="btn-muted" onClick={() => void load()}><Filter size={17} />Aplicar</button>
        </div>
      </section>

      {state === "loading" ? <LoadingState label="Carregando vendas..." />
        : state === "error" ? <ErrorState message="Não foi possível carregar as vendas." retry={() => void load()} />
        : !sales.length ? <EmptyState title="Nenhuma venda encontrada." />
        : (
          <div className="space-y-3">
            {sales.map((sale) => (
              <article key={sale.id} className={`card overflow-hidden ${sale.is_deleted || sale.status === "cancelled" ? "opacity-80" : ""}`}>
                <div className="grid gap-4 p-4 sm:grid-cols-[1fr_auto] sm:items-center sm:p-5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="truncate">{sale.customer_name || "Consumidor"}</strong>
                      <span className="badge bg-narnia-100 text-narnia-700">
                        {sale.fulfillment_type === "delivery" ? <><MapPin size={12} className="mr-1" />Entrega</> : <><PackageCheck size={12} className="mr-1" />Retirada</>}
                      </span>
                      {statusBadge(sale)}
                    </div>
                    <p className="mt-1 text-xs text-narnia-500">
                      #{sale.id.slice(0, 8).toUpperCase()} · {dateTime(sale.sold_at)} · {sale.stock_locations?.name} · {sale.app_users?.display_name}
                    </p>
                    <p className="mt-2 line-clamp-1 text-xs text-narnia-600">
                      {sale.sale_items.map((item) => `${Number(item.quantity).toLocaleString("pt-BR")}× ${item.products?.name || "Produto"}`).join(", ")}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-4 border-t border-narnia-100 pt-4 sm:block sm:border-0 sm:pt-0 sm:text-right">
                    <div>
                      <div className="text-xl font-black text-narnia-900">{money(sale.net_amount)}</div>
                      <div className="text-xs font-bold uppercase tracking-wider text-narnia-500">{paymentLabels[sale.payment_method] || sale.payment_method}</div>
                    </div>
                    <div className="mt-0 flex gap-2 sm:mt-3 sm:justify-end">
                      <button className="icon-action" onClick={() => setSelected(sale)}><Eye size={16} /><span>Detalhes</span></button>
                      {!sale.is_deleted && <ShareReceiptButton saleId={sale.id} customerName={sale.customer_name} compact />}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

      {selected && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-narnia-950/55 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
          <section className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-[2rem] bg-white shadow-2xl">
            <header className="sticky top-0 z-10 flex items-center justify-between border-b border-narnia-100 bg-white/95 p-5 backdrop-blur">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-narnia-500">Venda #{selected.id.slice(0, 8).toUpperCase()}</p>
                <h2 className="text-xl font-bold">Detalhes da venda</h2>
              </div>
              <button className="rounded-xl p-2 hover:bg-narnia-50" onClick={() => setSelected(null)}><X /></button>
            </header>
            <div className="space-y-5 p-5 sm:p-7">
              {selected.is_deleted && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-slate-800">
                  <strong>LANÇAMENTO EXCLUÍDO</strong>
                  <p className="mt-1 text-sm">{selected.deletion_reason || "Sem motivo informado"}</p>
                </div>
              )}
              {!selected.is_deleted && selected.status === "cancelled" && (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-red-800">
                  <strong>VENDA CANCELADA</strong>
                  <p className="mt-1 text-sm">{selected.cancellation_reason}</p>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-3">
                <Info label="Data" value={dateTime(selected.sold_at)} />
                <Info label="Atendente" value={selected.app_users?.display_name || "Equipe"} />
                <Info label="Estoque" value={selected.stock_locations?.name || "-"} />
                <Info label="Cliente" value={selected.customer_name || "Consumidor"} />
                <Info label="Telefone" value={selected.customer_phone || "Não informado"} />
                <Info label="Pagamento" value={paymentLabels[selected.payment_method] || selected.payment_method} />
              </div>

              {selected.fulfillment_type === "delivery" && (
                <div className="rounded-2xl bg-narnia-50 p-4"><strong>Endereço de entrega</strong><p className="mt-1 text-sm">{selected.delivery_address}</p></div>
              )}

              <div className="table-wrap">
                <table>
                  <thead><tr><th>Produto</th><th>Qtd.</th><th>Unitário</th><th>Total</th></tr></thead>
                  <tbody>
                    {selected.sale_items.map((item) => (
                      <tr key={item.id}>
                        <td>{item.products?.name}<span className="block text-xs text-narnia-500">{[item.products?.flavor, item.products?.size_label].filter(Boolean).join(" · ")}</span></td>
                        <td>{Number(item.quantity).toLocaleString("pt-BR")}</td>
                        <td>{money(item.unit_price)}</td>
                        <td className="font-semibold">{money(item.subtotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="ml-auto max-w-sm space-y-2 rounded-2xl bg-narnia-50 p-4">
                <Line label="Subtotal" value={money(selected.gross_amount)} />
                <Line label="Desconto" value={money(selected.discount_amount)} />
                <Line label="Entrega" value={money(selected.delivery_fee)} />
                <Line label="Total" value={money(selected.net_amount)} strong />
                {selected.payment_method === "cash" && <><Line label="Recebido" value={money(selected.amount_received)} /><Line label="Troco" value={money(selected.change_amount)} /></>}
              </div>

              {selected.notes && <div><strong>Observações</strong><p className="mt-1 text-sm text-narnia-600">{selected.notes}</p></div>}

              <div className="grid gap-3 sm:grid-cols-2">
                {!selected.is_deleted && <ShareReceiptButton saleId={selected.id} customerName={selected.customer_name} />}
                {isAdmin && !selected.is_deleted && selected.status === "completed" && (
                  <button className="btn-muted" disabled={busy} onClick={() => { setEditing(selected); setSelected(null); }}><Pencil size={17} />Editar venda</button>
                )}
                {isAdmin && !selected.is_deleted && selected.status === "completed" && (
                  <button className="btn border border-red-200 bg-red-50 text-red-700 hover:bg-red-100" disabled={busy} onClick={() => void cancelSale(selected)}><Ban size={17} />Cancelar venda</button>
                )}
                {isAdmin && !selected.is_deleted && (
                  <button className="btn border border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200" disabled={busy} onClick={() => void deleteSale(selected)}><Trash2 size={17} />Excluir lançamento</button>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {editing && (
        <SaleEditModal
          sale={editing}
          onClose={() => setEditing(null)}
          onSaved={(text) => {
            setEditing(null);
            setMessage(text);
            void load();
          }}
        />
      )}
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl border border-narnia-100 p-3"><span className="block text-xs text-narnia-500">{label}</span><strong className="mt-1 block break-words text-sm">{value}</strong></div>;
}

function Line({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return <div className={`flex justify-between ${strong ? "border-t border-narnia-200 pt-2 text-lg font-black" : "text-sm"}`}><span>{label}</span><span>{value}</span></div>;
}
