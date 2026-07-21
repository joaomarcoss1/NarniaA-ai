"use client";

import { useState } from "react";
import { LoaderCircle, Save, X } from "lucide-react";
import { apiFetch } from "@/lib/client-api";

export type ManagedExpense = {
  id: string;
  stock_location_id: string | null;
  description: string;
  category: string;
  amount: number;
  payment_method: string;
  expense_date: string;
  notes: string | null;
  receipt_url: string | null;
  supplier: string | null;
  status: "active" | "cancelled";
  is_deleted: boolean;
  deleted_at: string | null;
  deletion_reason: string | null;
  cancellation_reason: string | null;
  app_users: { display_name: string } | null;
  stock_locations: { name: string } | null;
};

type Location = { id: string; name: string };

const categories = [
  "Compra de mercadoria", "Energia", "Água", "Internet", "Transporte", "Embalagem",
  "Manutenção", "Alimentação", "Divulgação", "Equipamentos", "Outros",
];

const payments = {
  pix: "Pix", cash: "Dinheiro", debit: "Débito", credit: "Crédito",
  transfer: "Transferência", other: "Outro",
} as const;

function localDate(value: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Fortaleza",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}

export function ExpenseEditModal({
  expense,
  locations,
  onClose,
  onSaved,
}: {
  expense: ManagedExpense;
  locations: Location[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [description, setDescription] = useState(expense.description);
  const [amount, setAmount] = useState(String(Number(expense.amount)));
  const [expenseDate, setExpenseDate] = useState(localDate(expense.expense_date));
  const [category, setCategory] = useState(expense.category);
  const [paymentMethod, setPaymentMethod] = useState(expense.payment_method);
  const [locationId, setLocationId] = useState(expense.stock_location_id || "");
  const [supplier, setSupplier] = useState(expense.supplier || "");
  const [notes, setNotes] = useState(expense.notes || "");
  const [receiptUrl, setReceiptUrl] = useState(expense.receipt_url || "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      await apiFetch(`/api/expenses/${expense.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          description,
          amount: Number(amount),
          expense_date: new Date(`${expenseDate}T12:00:00-03:00`).toISOString(),
          category,
          payment_method: paymentMethod,
          stock_location_id: locationId || null,
          supplier: supplier || null,
          notes: notes || null,
          receipt_url: receiptUrl || null,
        }),
      });
      onSaved("Despesa editada com sucesso e registrada na auditoria.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível editar a despesa.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-narnia-950/60 p-4 backdrop-blur-sm"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}
    >
      <section className="max-h-[94vh] w-full max-w-2xl overflow-y-auto rounded-[2rem] bg-white shadow-2xl">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-narnia-100 bg-white/95 p-5 backdrop-blur">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-narnia-500">Correção financeira</p>
            <h2 className="text-xl font-bold">Editar despesa</h2>
          </div>
          <button type="button" className="rounded-xl p-2 hover:bg-narnia-50" onClick={onClose} disabled={busy}><X size={20} /></button>
        </header>
        <form className="space-y-4 p-5 sm:p-7" onSubmit={submit}>
          {message && <p role="alert" className="rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">{message}</p>}
          <div><label className="label">Descrição</label><input className="input" value={description} onChange={(event) => setDescription(event.target.value)} minLength={2} maxLength={180} required autoFocus /></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label">Valor</label><input className="input" type="number" min="0.01" step="0.01" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} required /></div>
            <div><label className="label">Data</label><input className="input" type="date" value={expenseDate} onChange={(event) => setExpenseDate(event.target.value)} required /></div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label">Categoria</label><select className="input" value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option key={item}>{item}</option>)}</select></div>
            <div><label className="label">Pagamento</label><select className="input" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>{Object.entries(payments).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
          </div>
          <div><label className="label">Estoque / local</label><select className="input" value={locationId} onChange={(event) => setLocationId(event.target.value)}><option value="">Geral</option>{locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}</select></div>
          <div><label className="label">Fornecedor</label><input className="input" value={supplier} onChange={(event) => setSupplier(event.target.value)} maxLength={120} /></div>
          <div><label className="label">Link do comprovante</label><input className="input" type="url" value={receiptUrl} onChange={(event) => setReceiptUrl(event.target.value)} placeholder="https://..." /></div>
          <div><label className="label">Observações</label><textarea className="input min-h-24" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={500} /></div>
          <div className="rounded-2xl border border-narnia-100 bg-narnia-50 p-4 text-sm text-narnia-700">Os dados anteriores e os novos valores ficarão disponíveis na auditoria.</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <button type="button" className="btn-muted" onClick={onClose} disabled={busy}>Cancelar edição</button>
            <button className="btn-gold" disabled={busy}>{busy ? <LoaderCircle className="animate-spin" size={17} /> : <Save size={17} />}Salvar alterações</button>
          </div>
        </form>
      </section>
    </div>
  );
}
