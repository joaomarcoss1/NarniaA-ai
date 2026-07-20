"use client";

import { useCallback, useEffect, useState } from "react";
import { Archive, Edit3, LoaderCircle, MapPin, Plus, Save, X } from "lucide-react";
import { apiFetch } from "@/lib/client-api";

type Location = {
  id: string;
  name: string;
  description: string | null;
};

type Draft = { name: string; description: string };

const emptyDraft: Draft = { name: "", description: "" };

export function LocationManager({ onChanged }: { onChanged?: () => void }) {
  const [locations, setLocations] = useState<Location[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editing, setEditing] = useState<Location | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<Location[]>("/api/locations");
      setLocations(Array.isArray(data) ? data : []);
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Não foi possível carregar os estoques." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function beginEdit(location: Location) {
    setEditing(location);
    setDraft({ name: location.name, description: location.description ?? "" });
    setMessage(null);
  }

  function cancel() {
    setEditing(null);
    setDraft(emptyDraft);
    setMessage(null);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const name = draft.name.replace(/\s+/g, " ").trim();
    if (name.length < 2) {
      setMessage({ kind: "error", text: "Informe um nome válido para o estoque." });
      return;
    }

    setBusy(editing?.id ?? "new");
    setMessage(null);
    try {
      const saved = await apiFetch<Location>(editing ? `/api/locations/${editing.id}` : "/api/locations", {
        method: editing ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, description: draft.description.replace(/\s+/g, " ").trim() || null }),
      });
      setLocations((current) => {
        const next = editing
          ? current.map((item) => item.id === saved.id ? saved : item)
          : [...current, saved];
        return next.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
      });
      setMessage({ kind: "success", text: editing ? "Estoque renomeado com sucesso." : "Estoque criado com sucesso." });
      setEditing(null);
      setDraft(emptyDraft);
      onChanged?.();
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Não foi possível salvar o estoque." });
    } finally {
      setBusy(null);
    }
  }

  async function archive(location: Location) {
    if (busy || !window.confirm(`Excluir o estoque "${location.name}"?\n\nO histórico será preservado.`)) return;
    setBusy(location.id);
    setMessage(null);
    try {
      await apiFetch(`/api/locations/${location.id}`, { method: "DELETE" });
      setLocations((current) => current.filter((item) => item.id !== location.id));
      if (editing?.id === location.id) cancel();
      setMessage({ kind: "success", text: "Estoque excluído da lista ativa." });
      onChanged?.();
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Não foi possível excluir o estoque." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.16em] text-narnia-500">Locais</p>
          <h2 className="text-lg font-bold">Gerenciar estoques</h2>
          <p className="mt-1 text-sm text-narnia-500">Crie, edite ou arquive os nomes usados no inventário.</p>
        </div>
        {!editing && (
          <button type="button" className="btn-muted" onClick={() => { setEditing({ id: "", name: "", description: null }); setDraft(emptyDraft); }}>
            <Plus size={17} /> Novo estoque
          </button>
        )}
      </div>

      {(editing || locations.length === 0) && (
        <form onSubmit={submit} className="mt-5 rounded-2xl border border-narnia-100 bg-narnia-50/60 p-4">
          <div className="flex items-center justify-between gap-3">
            <strong>{editing?.id ? "Editar estoque" : "Novo estoque"}</strong>
            {locations.length > 0 && <button type="button" onClick={cancel} className="rounded-xl p-2 text-narnia-600 hover:bg-white" aria-label="Fechar formulário"><X size={18} /></button>}
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
            <input className="input" placeholder="Nome do estoque" value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} maxLength={80} required />
            <input className="input" placeholder="Descrição opcional" value={draft.description} onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))} maxLength={160} />
            <button className="btn-gold whitespace-nowrap" disabled={Boolean(busy)}>
              {busy ? <LoaderCircle size={18} className="animate-spin" /> : <Save size={18} />}
              {busy ? "Salvando..." : "Salvar"}
            </button>
          </div>
        </form>
      )}

      {message && <p role="status" className={`form-message mt-4 ${message.kind === "error" ? "form-message--error" : "form-message--success"}`}>{message.text}</p>}

      {loading ? (
        <div className="mt-4 flex min-h-24 items-center justify-center text-narnia-500"><LoaderCircle className="animate-spin" size={22} /></div>
      ) : locations.length === 0 ? (
        <div className="state-box mt-4 min-h-32"><MapPin size={27} /><strong>Nenhum estoque cadastrado.</strong></div>
      ) : (
        <div className="stable-list mt-4 grid gap-3 md:grid-cols-2">
          {locations.map((location) => (
            <article key={location.id} className="location-row">
              <div className="min-w-0">
                <h3 className="break-words font-semibold">{location.name}</h3>
                <p className="mt-1 min-h-5 break-words text-xs text-narnia-500">{location.description || "Sem descrição"}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                <button type="button" className="icon-only" onClick={() => beginEdit(location)} disabled={Boolean(busy)} aria-label={`Editar ${location.name}`}><Edit3 size={17} /></button>
                <button type="button" className="icon-only text-red-700" onClick={() => void archive(location)} disabled={Boolean(busy)} aria-label={`Excluir ${location.name}`}>
                  {busy === location.id ? <LoaderCircle className="animate-spin" size={17} /> : <Archive size={17} />}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
