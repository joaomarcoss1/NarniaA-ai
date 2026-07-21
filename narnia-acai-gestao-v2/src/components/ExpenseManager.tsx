"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Ban, Loader2, Pencil, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/client-api";
import { dateTime, money } from "@/lib/format";
import { EmptyState, ErrorState, LoadingState } from "./AsyncState";
import { ExpenseEditModal, ManagedExpense } from "./ExpenseEditModal";

type Location = { id: string; name: string };

const categories = [
  "Compra de mercadoria", "Energia", "Água", "Internet", "Transporte", "Embalagem",
  "Manutenção", "Alimentação", "Divulgação", "Equipamentos", "Outros",
];

const payments = {
  pix: "Pix", cash: "Dinheiro", debit: "Débito", credit: "Crédito",
  transfer: "Transferência", other: "Outro",
} as const;

export function ExpenseManager({ isAdmin }: { isAdmin: boolean }) {
  const [expenses, setExpenses] = useState<ManagedExpense[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [status, setStatus] = useState("active");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<ManagedExpense | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setState("loading");
    try {
      const [items, stocks] = await Promise.all([
        apiFetch<ManagedExpense[]>(`/api/expenses?status=${status}`),
        apiFetch<Location[]>("/api/locations"),
      ]);
      setExpenses(items);
      setLocations(stocks);
      setState("ready");
    } catch {
      setState("error");
    }
  }, [status]);

  useEffect(() => { void load(); }, [load]);

  const shown = useMemo(() => {
    const query = search.trim().toLowerCase();
    return query
      ? expenses.filter((expense) => `${expense.description} ${expense.category} ${expense.supplier || ""}`.toLowerCase().includes(query))
      : expenses;
  }, [expenses, search]);

  const total = shown.filter((expense) => expense.status === "active" && !expense.is_deleted)
    .reduce((sum, expense) => sum + Number(expense.amount), 0);

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    const form = event.currentTarget;
    const raw = Object.fromEntries(new FormData(form));
    const localDate = String(raw.expense_date || "");
    const body = {
      ...raw,
      expense_date: localDate ? new Date(`${localDate}T12:00:00-03:00`).toISOString() : undefined,
    };
    try {
      await apiFetch("/api/expenses", {
        method: "POST",
        headers: { "content-type": "application/json", "x-idempotency-key": crypto.randomUUID() },
        body: JSON.stringify(body),
      });
      form.reset();
      setMessage("Despesa registrada com sucesso.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível registrar a despesa.");
    } finally {
      setBusy(false);
    }
  }

  async function cancelExpense(expense: ManagedExpense) {
    const reason = window.prompt(`Motivo do cancelamento de "${expense.description}":`);
    if (!reason) return;
    setBusy(true);
    setMessage("");
    try {
      await apiFetch(`/api/expenses/${expense.id}/cancel`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      setMessage("Despesa cancelada com sucesso.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível cancelar a despesa.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteExpense(expense: ManagedExpense) {
    const reason = window.prompt(
      `Informe o motivo da EXCLUSÃO de "${expense.description}".\n\nA despesa será retirada das listas e relatórios normais, mas ficará preservada na auditoria.`,
    );
    if (!reason) return;
    if (!window.confirm("Confirmar exclusão deste lançamento de despesa?")) return;

    setBusy(true);
    setMessage("");
    try {
      await apiFetch(`/api/expenses/${expense.id}`, {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      setMessage("Despesa excluída com segurança e preservada na auditoria.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível excluir a despesa.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
      <section className="space-y-4">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm text-narnia-500">Financeiro</p>
            <h1 className="text-2xl font-bold">Despesas</h1>
            <p className="mt-1 text-sm text-narnia-600">Registre, corrija, cancele ou exclua lançamentos financeiros incorretos.</p>
          </div>
          <div className="card px-5 py-3">
            <span className="block text-xs text-narnia-500">Total ativo</span>
            <strong className="text-xl text-narnia-900">{money(total)}</strong>
          </div>
        </header>

        {message && <div className="rounded-2xl border border-narnia-100 bg-white px-4 py-3 text-sm">{message}</div>}

        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-narnia-400" size={18} />
            <input className="input pl-11" placeholder="Buscar descrição, categoria ou fornecedor" value={search} onChange={(event) => setSearch(event.target.value)} />
          </div>
          <select className="input sm:w-44" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="active">Ativas</option>
            <option value="cancelled">Canceladas</option>
            {isAdmin && <option value="deleted">Excluídas</option>}
          </select>
          <button className="btn-muted" onClick={() => void load()}><RefreshCw size={17} />Atualizar</button>
        </div>

        {state === "loading" ? <LoadingState />
          : state === "error" ? <ErrorState message="Não foi possível carregar as despesas." retry={() => void load()} />
          : !shown.length ? <EmptyState title="Nenhuma despesa encontrada." />
          : (
            <div className="space-y-3">
              {shown.map((expense) => (
                <article key={expense.id} className={`card p-4 ${expense.is_deleted || expense.status === "cancelled" ? "opacity-75" : ""}`}>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <strong>{expense.description}</strong>
                        <span className="badge bg-narnia-50 text-narnia-700">{expense.category}</span>
                        {expense.is_deleted
                          ? <span className="badge bg-slate-100 text-slate-700">Excluída</span>
                          : expense.status === "cancelled" && <span className="badge bg-red-50 text-red-700">Cancelada</span>}
                      </div>
                      <p className="mt-1 text-xs text-narnia-500">
                        {dateTime(expense.expense_date)} · {payments[expense.payment_method as keyof typeof payments] || expense.payment_method} · {expense.app_users?.display_name || "Equipe"}{expense.stock_locations?.name ? ` · ${expense.stock_locations.name}` : ""}
                      </p>
                      {expense.supplier && <p className="mt-1 text-xs text-narnia-600">Fornecedor: {expense.supplier}</p>}
                      {expense.is_deleted && expense.deletion_reason && <p className="mt-2 text-xs font-medium text-slate-700">Exclusão: {expense.deletion_reason}</p>}
                      {!expense.is_deleted && expense.cancellation_reason && <p className="mt-2 text-xs font-medium text-red-700">Motivo: {expense.cancellation_reason}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                      <strong className="mr-1 text-lg">{money(expense.amount)}</strong>
                      {isAdmin && expense.status === "active" && !expense.is_deleted && (
                        <button className="icon-action" disabled={busy} onClick={() => setEditing(expense)}><Pencil size={16} /><span>Editar</span></button>
                      )}
                      {isAdmin && expense.status === "active" && !expense.is_deleted && (
                        <button className="icon-action icon-action--danger" disabled={busy} onClick={() => void cancelExpense(expense)}><Ban size={16} /><span>Cancelar</span></button>
                      )}
                      {isAdmin && !expense.is_deleted && (
                        <button className="icon-action" disabled={busy} onClick={() => void deleteExpense(expense)}><Trash2 size={16} /><span>Excluir</span></button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
      </section>

      <aside className="card p-5 sm:p-6">
        <div className="mb-5 flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-narnia-700 to-fuchsia-500 text-white"><Plus size={19} /></span>
          <div><h2 className="font-bold">Nova despesa</h2><p className="text-xs text-narnia-500">Preencha somente o necessário.</p></div>
        </div>
        <form className="space-y-4" onSubmit={create}>
          <div><label className="label">Descrição</label><input className="input" name="description" required minLength={2} /></div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
            <div><label className="label">Valor</label><input className="input" name="amount" type="number" min="0.01" step="0.01" inputMode="decimal" required /></div>
            <div><label className="label">Data</label><input className="input" name="expense_date" type="date" defaultValue={new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" }).format(new Date())} /></div>
          </div>
          <div><label className="label">Categoria</label><select className="input" name="category" defaultValue="Outros">{categories.map((category) => <option key={category}>{category}</option>)}</select></div>
          <div><label className="label">Pagamento</label><select className="input" name="payment_method" defaultValue="pix">{Object.entries(payments).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
          <details className="rounded-2xl border border-narnia-100 p-4">
            <summary className="cursor-pointer font-semibold">Mais informações</summary>
            <div className="mt-4 space-y-4">
              <div><label className="label">Estoque/local</label><select className="input" name="stock_location_id"><option value="">Geral</option>{locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}</select></div>
              <div><label className="label">Fornecedor</label><input className="input" name="supplier" /></div>
              <div><label className="label">Link do comprovante</label><input className="input" name="receipt_url" type="url" placeholder="https://..." /></div>
              <div><label className="label">Observação</label><textarea className="input min-h-24" name="notes" /></div>
            </div>
          </details>
          <button className="btn-gold w-full" disabled={busy}>{busy ? <Loader2 className="animate-spin" size={17} /> : <Plus size={17} />}Salvar despesa</button>
        </form>
      </aside>

      {editing && (
        <ExpenseEditModal
          expense={editing}
          locations={locations}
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
