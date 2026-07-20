"use client";

import { useEffect, useMemo, useState } from "react";
import { BarChart3, Download, FileText, Loader2, Package, ReceiptText, TrendingUp } from "lucide-react";
import { money } from "@/lib/format";

type Summary = {
  salesCount: number;
  revenue: number;
  discount: number;
  costs: number;
  expenses: number;
  profit: number;
  averageTicket: number;
  topProducts: Array<{ name: string; quantity: number; revenue: number }>;
};

const today = new Date().toISOString().slice(0, 10);
const monthStart = `${today.slice(0, 8)}01`;

const reportTypes = [
  { value: "complete", label: "Relatório completo", description: "Vendas, financeiro, produtos e estoque", icon: FileText },
  { value: "sales", label: "Vendas detalhadas", description: "Pedidos, clientes, itens e pagamentos", icon: ReceiptText },
  { value: "financial", label: "Financeiro", description: "Receitas, custos, despesas e resultado", icon: TrendingUp },
  { value: "stock", label: "Posição de estoque", description: "Saldo atual e produtos com estoque baixo", icon: Package },
];

export default function ReportsPage() {
  const [start, setStart] = useState(monthStart);
  const [end, setEnd] = useState(today);
  const [type, setType] = useState("complete");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");

  const query = useMemo(() => new URLSearchParams({ start, end, type }).toString(), [start, end, type]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetch(`/api/reports/summary?${new URLSearchParams({ start, end })}`, {
      credentials: "include",
      signal: controller.signal,
    })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Não foi possível carregar o resumo.");
        setSummary(body);
      })
      .catch((cause) => {
        if (cause.name !== "AbortError") setError(cause instanceof Error ? cause.message : "Erro inesperado.");
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [start, end]);

  async function downloadPdf() {
    setDownloading(true);
    setError("");
    try {
      const response = await fetch(`/api/reports/pdf?${query}`, { credentials: "include" });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error || "Não foi possível gerar o relatório.");
      }
      const blob = await response.blob();
      const file = new File([blob], `relatorio-narnia-${start}-${end}.pdf`, { type: "application/pdf" });

      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: "Relatório Nárnia Açaí", files: [file] });
      } else {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = file.name;
        anchor.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      }
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      setError(cause instanceof Error ? cause.message : "Erro inesperado.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-narnia-950 via-narnia-800 to-fuchsia-800 p-6 text-white shadow-soft sm:p-8">
        <div className="max-w-2xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold uppercase tracking-[.18em]">
            <BarChart3 size={15} /> Inteligência gerencial
          </div>
          <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Relatórios profissionais</h1>
          <p className="mt-3 text-sm leading-6 text-white/75 sm:text-base">
            Gere PDFs premium com a identidade da Nárnia Açaí, indicadores, vendas, despesas, produtos e estoque.
          </p>
        </div>
      </header>

      <section className="card grid gap-4 p-5 sm:grid-cols-3 sm:p-6">
        <div>
          <label className="label">Data inicial</label>
          <input className="input" type="date" value={start} max={end} onChange={(event) => setStart(event.target.value)} />
        </div>
        <div>
          <label className="label">Data final</label>
          <input className="input" type="date" value={end} min={start} max={today} onChange={(event) => setEnd(event.target.value)} />
        </div>
        <button type="button" onClick={downloadPdf} disabled={downloading || loading} className="btn-gold self-end">
          {downloading ? <Loader2 className="animate-spin" size={18} /> : <Download size={18} />}
          {downloading ? "Gerando PDF..." : "Gerar PDF"}
        </button>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {reportTypes.map((option) => {
          const Icon = option.icon;
          const selected = type === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => setType(option.value)}
              className={`card flex min-h-32 items-start gap-4 p-4 text-left transition ${selected ? "border-narnia-500 ring-4 ring-narnia-100" : ""}`}
            >
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${selected ? "bg-narnia-900 text-white" : "bg-narnia-100 text-narnia-700"}`}>
                <Icon size={21} />
              </span>
              <span>
                <strong className="block text-sm">{option.label}</strong>
                <span className="mt-1 block text-xs leading-5 text-narnia-500">{option.description}</span>
              </span>
            </button>
          );
        })}
      </section>

      {error && <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}

      {loading ? (
        <div className="state-box"><Loader2 className="animate-spin" /><strong>Calculando indicadores...</strong></div>
      ) : summary ? (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ["Faturamento", money(summary.revenue), "from-emerald-500 to-teal-600"],
              ["Resultado", money(summary.profit), "from-narnia-700 to-fuchsia-700"],
              ["Vendas", String(summary.salesCount), "from-sky-500 to-blue-700"],
              ["Ticket médio", money(summary.averageTicket), "from-amber-400 to-orange-600"],
            ].map(([label, value, gradient]) => (
              <article key={label} className={`overflow-hidden rounded-3xl bg-gradient-to-br ${gradient} p-4 text-white shadow-soft sm:p-5`}>
                <p className="text-xs font-bold uppercase tracking-wider text-white/70">{label}</p>
                <p className="mt-2 break-words text-xl font-black sm:text-2xl">{value}</p>
              </article>
            ))}
          </section>

          <section className="grid gap-4 lg:grid-cols-[1.1fr_.9fr]">
            <article className="card p-5 sm:p-6">
              <h2 className="text-lg font-bold">Visão financeira</h2>
              <div className="mt-5 space-y-4">
                {[
                  ["Receita líquida", summary.revenue],
                  ["Custo dos produtos", summary.costs],
                  ["Despesas", summary.expenses],
                  ["Descontos concedidos", summary.discount],
                ].map(([label, value]) => (
                  <div key={String(label)} className="flex items-center justify-between gap-4 border-b border-narnia-100 pb-3 text-sm">
                    <span className="text-narnia-600">{label}</span>
                    <strong>{money(Number(value))}</strong>
                  </div>
                ))}
              </div>
            </article>

            <article className="card p-5 sm:p-6">
              <h2 className="text-lg font-bold">Produtos em destaque</h2>
              <div className="mt-5 space-y-3">
                {summary.topProducts.length ? summary.topProducts.map((product, index) => (
                  <div key={product.name} className="flex items-center gap-3 rounded-2xl bg-narnia-50 p-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white font-black text-narnia-700 shadow-sm">{index + 1}</span>
                    <span className="min-w-0 flex-1">
                      <strong className="block truncate text-sm">{product.name}</strong>
                      <span className="text-xs text-narnia-500">{product.quantity.toLocaleString("pt-BR")} vendidos</span>
                    </span>
                    <strong className="text-sm">{money(product.revenue)}</strong>
                  </div>
                )) : <p className="text-sm text-narnia-500">Nenhum produto vendido no período.</p>}
              </div>
            </article>
          </section>
        </>
      ) : null}
    </div>
  );
}
