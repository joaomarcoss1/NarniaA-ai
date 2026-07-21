"use client";

import { useCallback, useEffect, useState } from "react";
import { Archive, Edit3, LoaderCircle, MapPin, Plus, RotateCcw, Save, X } from "lucide-react";
import { apiFetch } from "@/lib/client-api";

type Location = {
  id: string;
  name: string;
  description: string | null;
  address: string | null;
  is_active: boolean;
};

type Draft = { name: string; description: string; address: string };
const emptyDraft: Draft = { name: "", description: "", address: "" };

export function LocationManager({ onChanged }: { onChanged?: () => void }) {
  const [locations, setLocations] = useState<Location[]>([]);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editing, setEditing] = useState<Location | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<Location[]>(`/api/locations${showArchived ? "?include_inactive=true" : ""}`);
      setLocations(Array.isArray(data) ? data : []);
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Não foi possível carregar os estoques." });
    } finally {
      setLoading(false);
    }
  }, [showArchived]);

  useEffect(() => { void load(); }, [load]);

  function beginEdit(location: Location) {
    setEditing(location);
    setDraft({ name: location.name, description: location.description ?? "", address: location.address ?? "" });
    setMessage(null);
  }

  function beginCreate() {
    setEditing({ id: "", name: "", description: null, address: null, is_active: true });
    setDraft(emptyDraft);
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
    setBusy(editing?.id || "new");
    setMessage(null);
    try {
      await apiFetch<Location>(editing?.id ? `/api/locations/${editing.id}` : "/api/locations", {
        method: editing?.id ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          description: draft.description.replace(/\s+/g, " ").trim() || null,
          address: draft.address.replace(/\s+/g, " ").trim() || null,
        }),
      });
      setMessage({ kind: "success", text: editing?.id ? "Estoque atualizado com sucesso." : "Estoque criado com sucesso." });
      setEditing(null);
      setDraft(emptyDraft);
      await load();
      onChanged?.();
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Não foi possível salvar o estoque." });
    } finally {
      setBusy(null);
    }
  }

  async function archive(location: Location) {
    if (busy || !window.confirm(`Arquivar o estoque "${location.name}"?\n\nO histórico será preservado.`)) return;
    setBusy(location.id);
    setMessage(null);
    try {
      await apiFetch(`/api/locations/${location.id}`, { method: "DELETE" });
      setMessage({ kind: "success", text: "Estoque arquivado. O histórico foi preservado." });
      await load();
      onChanged?.();
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Não foi possível arquivar o estoque." });
    } finally {
      setBusy(null);
    }
  }

  async function reactivate(location: Location) {
    if (busy) return;
    setBusy(location.id);
    setMessage(null);
    try {
      await apiFetch(`/api/locations/${location.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ is_active: true }),
      });
      setMessage({ kind: "success", text: "Estoque reativado com sucesso." });
      await load();
      onChanged?.();
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Não foi possível reativar o estoque." });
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
          <p className="mt-1 text-sm text-narnia-500">Crie locais, registre endereço e preserve arquivados no histórico.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="flex items-center gap-2 rounded-xl border border-narnia-100 bg-white px-3 py-2 text-sm font-semibold text-narnia-700">
            <input type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} />
            Mostrar arquivados
          </label>
          {!editing && <button type="button" className="btn-muted" onClick={beginCreate}><Plus size={17} /> Novo estoque</button>}
        </div>
      </div>

      {(editing || locations.length === 0) && (
        <form onSubmit={submit} className="mt-5 rounded-2xl border border-narnia-100 bg-narnia-50/60 p-4">
          <div className="flex items-center justify-between gap-3">
            <strong>{editing?.id ? "Editar estoque" : "Novo estoque"}</strong>
            {locations.length > 0 && <button type="button" onClick={cancel} className="rounded-xl p-2 text-narnia-600 hover:bg-white" aria-label="Fechar formulário"><X size={18} /></button>}
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <label className="space-y-1 text-sm font-semibold text-narnia-700">Nome<input className="input" placeholder="Ex.: Loja principal" value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} maxLength={80} required /></label>
            <label className="space-y-1 text-sm font-semibold text-narnia-700">Descrição<input className="input" placeholder="Descrição opcional" value={draft.description} onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))} maxLength={160} /></label>
            <label className="space-y-1 text-sm font-semibold text-narnia-700 md:col-span-2">Endereço<input className="input" placeholder="Endereço opcional do local" value={draft.address} onChange={(e) => setDraft((d) => ({ ...d, address: e.target.value }))} maxLength={240} /></label>
          </div>
          <div className="mt-4 flex justify-end"><button className="btn-gold whitespace-nowrap" disabled={Boolean(busy)}>{busy ? <LoaderCircle size={18} className="animate-spin" /> : <Save size={18} />}{busy ? "Salvando..." : "Salvar estoque"}</button></div>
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
            <article key={location.id} className={`location-row ${!location.is_active ? "opacity-65" : ""}`}>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2"><h3 className="break-words font-semibold">{location.name}</h3>{!location.is_active && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">Arquivado</span>}</div>
                <p className="mt-1 break-words text-xs text-narnia-500">{location.description || "Sem descrição"}</p>
                {location.address && <p className="mt-1 flex items-start gap-1 break-words text-xs text-narnia-500"><MapPin className="mt-0.5 shrink-0" size={13} />{location.address}</p>}
              </div>
              <div className="flex shrink-0 gap-1">
                <button type="button" className="icon-only" onClick={() => beginEdit(location)} disabled={Boolean(busy)} aria-label={`Editar ${location.name}`}><Edit3 size={17} /></button>
                {location.is_active ? (
                  <button type="button" className="icon-only text-red-700" onClick={() => void archive(location)} disabled={Boolean(busy)} aria-label={`Arquivar ${location.name}`}>{busy === location.id ? <LoaderCircle className="animate-spin" size={17} /> : <Archive size={17} />}</button>
                ) : (
                  <button type="button" className="icon-only text-emerald-700" onClick={() => void reactivate(location)} disabled={Boolean(busy)} aria-label={`Reativar ${location.name}`}>{busy === location.id ? <LoaderCircle className="animate-spin" size={17} /> : <RotateCcw size={17} />}</button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
