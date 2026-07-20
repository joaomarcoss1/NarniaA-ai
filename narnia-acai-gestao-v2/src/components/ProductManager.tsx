"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Archive, Edit3, LoaderCircle, PackagePlus, RefreshCw, Save, Search, X } from "lucide-react";
import { apiFetch, ApiError } from "@/lib/client-api";
import { money } from "@/lib/format";

type Product = {
  id: string;
  name: string;
  flavor: string | null;
  size_label: string | null;
  current_cost: number;
  sale_price: number;
  default_min_stock: number;
};

type ProductDraft = {
  name: string;
  flavor: string;
  size_label: string;
  current_cost: string;
  sale_price: string;
  default_min_stock: string;
};

const emptyDraft: ProductDraft = {
  name: "",
  flavor: "",
  size_label: "",
  current_cost: "",
  sale_price: "",
  default_min_stock: "0",
};

function toDraft(product: Product): ProductDraft {
  return {
    name: product.name,
    flavor: product.flavor ?? "",
    size_label: product.size_label ?? "",
    current_cost: String(product.current_cost ?? 0),
    sale_price: String(product.sale_price ?? 0),
    default_min_stock: String(product.default_min_stock ?? 0),
  };
}

function cleanText(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

export function ProductManager() {
  const [products, setProducts] = useState<Product[]>([]);
  const [draft, setDraft] = useState<ProductDraft>(emptyDraft);
  const [editing, setEditing] = useState<Product | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [busyId, setBusyId] = useState<string | "new" | null>(null);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    setStatus("loading");
    setMessage(null);
    try {
      const data = await apiFetch<Product[]>("/api/products");
      setProducts(Array.isArray(data) ? data : []);
      setStatus("ready");
    } catch (error) {
      setStatus("error");
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Não foi possível carregar os produtos." });
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const shown = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("pt-BR");
    if (!normalized) return products;
    return products.filter((product) =>
      [product.name, product.flavor, product.size_label]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("pt-BR")
        .includes(normalized),
    );
  }, [products, query]);

  function startEdit(product: Product) {
    setEditing(product);
    setDraft(toDraft(product));
    setMessage(null);
    requestAnimationFrame(() => document.getElementById("product-form")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  function cancelEdit() {
    setEditing(null);
    setDraft(emptyDraft);
    setMessage(null);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyId) return;

    const payload = {
      name: cleanText(draft.name),
      flavor: cleanText(draft.flavor) || null,
      size_label: cleanText(draft.size_label) || null,
      current_cost: Number(draft.current_cost),
      sale_price: Number(draft.sale_price),
      default_min_stock: Number(draft.default_min_stock || 0),
    };

    if (payload.name.length < 2) {
      setMessage({ kind: "error", text: "Informe um nome válido para o produto." });
      return;
    }

    setBusyId(editing?.id ?? "new");
    setMessage(null);
    try {
      const saved = await apiFetch<Product>(editing ? `/api/products/${editing.id}` : "/api/products", {
        method: editing ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });

      setProducts((current) => {
        const next = editing
          ? current.map((product) => product.id === saved.id ? saved : product)
          : [...current, saved];
        return next.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
      });
      setEditing(null);
      setDraft(emptyDraft);
      setMessage({ kind: "success", text: editing ? "Produto atualizado com sucesso." : "Produto adicionado com sucesso." });
    } catch (error) {
      setMessage({
        kind: "error",
        text: error instanceof ApiError ? error.message : "Não foi possível salvar o produto.",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function archive(product: Product) {
    if (busyId) return;
    const confirmed = window.confirm(`Excluir "${product.name}" do catálogo?\n\nO histórico de vendas será preservado.`);
    if (!confirmed) return;

    setBusyId(product.id);
    setMessage(null);
    try {
      await apiFetch(`/api/products/${product.id}`, { method: "DELETE" });
      setProducts((current) => current.filter((item) => item.id !== product.id));
      if (editing?.id === product.id) cancelEdit();
      setMessage({ kind: "success", text: "Produto excluído do catálogo." });
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Não foi possível excluir o produto." });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_390px]">
      <section className="min-w-0 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm text-narnia-500">Catálogo</p>
            <h1 className="text-2xl font-bold">Produtos</h1>
            <p className="mt-1 text-sm text-narnia-500">Cadastre, edite ou retire itens sem perder o histórico.</p>
          </div>
          <button type="button" className="btn-muted shrink-0" onClick={() => void load()} disabled={status === "loading"}>
            <RefreshCw size={17} className={status === "loading" ? "animate-spin" : ""} />
            Atualizar
          </button>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-narnia-400" size={18} />
          <input className="input pl-11" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por nome, sabor ou tamanho" />
        </div>

        {status === "loading" && (
          <div className="state-box"><LoaderCircle className="animate-spin" size={28} /><strong>Carregando produtos</strong></div>
        )}
        {status === "error" && (
          <div className="state-box border-red-100 bg-red-50/70 text-red-800">
            <strong>Não foi possível carregar os produtos.</strong>
            <button type="button" className="btn-muted" onClick={() => void load()}>Tentar novamente</button>
          </div>
        )}
        {status === "ready" && shown.length === 0 && (
          <div className="state-box">
            <PackagePlus size={30} className="text-narnia-500" />
            <strong>{query ? "Nenhum produto corresponde à busca." : "Nenhum produto cadastrado."}</strong>
            <span>{query ? "Revise o termo pesquisado." : "Use o formulário ao lado para criar o primeiro item."}</span>
          </div>
        )}

        <div className="stable-list space-y-3">
          {shown.map((product) => (
            <article key={product.id} className="card product-row p-4">
              <div className="min-w-0">
                <h2 className="break-words font-semibold leading-snug">{product.name}</h2>
                <p className="mt-1 min-h-5 break-words text-xs text-narnia-500">
                  {[product.flavor, product.size_label].filter(Boolean).join(" · ") || "Sem variação informada"}
                </p>
              </div>
              <div className="product-price">
                <strong>{money(product.sale_price)}</strong>
                <span>Custo {money(product.current_cost)}</span>
              </div>
              <div className="product-actions">
                <button type="button" className="icon-action" onClick={() => startEdit(product)} disabled={Boolean(busyId)} aria-label={`Editar ${product.name}`}>
                  <Edit3 size={17} /><span>Editar</span>
                </button>
                <button type="button" className="icon-action icon-action--danger" onClick={() => void archive(product)} disabled={Boolean(busyId)} aria-label={`Excluir ${product.name}`}>
                  {busyId === product.id ? <LoaderCircle className="animate-spin" size={17} /> : <Archive size={17} />}<span>Excluir</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <aside id="product-form" className="card sticky-panel p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[.16em] text-narnia-500">{editing ? "Edição" : "Cadastro"}</p>
            <h2 className="text-lg font-bold">{editing ? "Editar produto" : "Novo produto"}</h2>
          </div>
          {editing && <button type="button" className="rounded-xl p-2 text-narnia-600 hover:bg-narnia-50" onClick={cancelEdit} aria-label="Cancelar edição"><X size={19} /></button>}
        </div>

        <form onSubmit={submit} className="mt-5 space-y-4">
          <div><label className="label" htmlFor="product-name">Nome</label><input id="product-name" className="input" value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} required maxLength={120} autoComplete="off" /></div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
            <div><label className="label" htmlFor="product-flavor">Sabor</label><input id="product-flavor" className="input" value={draft.flavor} onChange={(e) => setDraft((d) => ({ ...d, flavor: e.target.value }))} maxLength={80} /></div>
            <div><label className="label" htmlFor="product-size">Tamanho</label><input id="product-size" className="input" value={draft.size_label} onChange={(e) => setDraft((d) => ({ ...d, size_label: e.target.value }))} maxLength={40} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor="product-cost">Custo</label><input id="product-cost" className="input" value={draft.current_cost} onChange={(e) => setDraft((d) => ({ ...d, current_cost: e.target.value }))} inputMode="decimal" type="number" step=".01" min="0" required /></div>
            <div><label className="label" htmlFor="product-price">Venda</label><input id="product-price" className="input" value={draft.sale_price} onChange={(e) => setDraft((d) => ({ ...d, sale_price: e.target.value }))} inputMode="decimal" type="number" step=".01" min="0" required /></div>
          </div>
          <div><label className="label" htmlFor="product-min">Estoque mínimo</label><input id="product-min" className="input" value={draft.default_min_stock} onChange={(e) => setDraft((d) => ({ ...d, default_min_stock: e.target.value }))} inputMode="decimal" type="number" step=".001" min="0" /></div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <button disabled={Boolean(busyId)} className="btn-gold flex-1">
              {busyId ? <LoaderCircle className="animate-spin" size={18} /> : <Save size={18} />}
              {busyId ? "Salvando..." : editing ? "Salvar alterações" : "Adicionar produto"}
            </button>
            {editing && <button type="button" className="btn-muted" onClick={cancelEdit} disabled={Boolean(busyId)}>Cancelar</button>}
          </div>
          {message && <p role="status" className={`form-message ${message.kind === "error" ? "form-message--error" : "form-message--success"}`}>{message.text}</p>}
        </form>
      </aside>
    </div>
  );
}
