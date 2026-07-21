"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Package,
  ReceiptText,
  ShoppingBag,
  TrendingUp,
} from "lucide-react";
import { money } from "@/lib/format";

type Summary = {
  salesCount: number;
  cancelledSales: number;
  revenue: number;
  gross: number;
  deliveryFees: number;
  discount: number;
  costs: number;
  expenses: number;
  cancelledExpenses: number;
  profit: number;
  margin: number;
  averageTicket: number;
  itemsSold: number;
  topProducts: Array<{ name: string; quantity: number; revenue: number; cost: number; profit: number }>;
  payments: Array<{ label: string; value: number }>;
  expenseCategories: Array<{ label: string; value: number }>;
  stockValue: number;
  lowStock: number;
};

type Location = { id: string; name: string };
const localDate = (date = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" }).format(date);
const today = localDate();
const monthStart = `${today.slice(0, 8)}01`;
const paymentLabels: Record<string, string> = { pix: "Pix", cash: "Dinheiro", debit: "Débito", credit: "Crédito", other: "Outro" };
const types = [
  { value: "complete", label: "Completo", description: "Visão geral com vendas, financeiro, produtos e estoque", icon: FileText },
  { value: "sales", label: "Vendas", description: "Pedidos, clientes, pagamentos, itens e cancelamentos", icon: ShoppingBag },
  { value: "financial", label: "Financeiro", description: "Receita, custos, despesas, margem e categorias", icon: TrendingUp },
  { value: "stock", label: "Estoque", description: "Saldos, mínimos e valor atual do inventário", icon: Package },
  { value: "products", label: "Produtos", description: "Quantidade, receita, custo e lucro por produto", icon: BarChart3 },
  { value: "expenses", label: "Despesas", description: "Detalhamento de gastos ativos e cancelados", icon: ReceiptText },
];

export function ReportsManager() {
  const [start, setStart] = useState(monthStart);
  const [end, setEnd] = useState(today);
  const [type, setType] = useState("complete");
  const [locationId, setLocationId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [locations, setLocations] = useState<Location[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState("");
  const [error, setError] = useState("");

  const params = useMemo(() => {
    const value = new URLSearchParams({ start, end, type });
    if (locationId) value.set("location_id", locationId);
    if (paymentMethod) value.set("payment_method", paymentMethod);
    return value;
  }, [start, end, type, locationId, paymentMethod]);

  useEffect(() => {
    fetch("/api/locations", { credentials: "include" })
      .then((response) => response.ok ? response.json() : [])
      .then((data) => setLocations(Array.isArray(data) ? data : []))
      .catch(() => setLocations([]));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const summaryParams = new URLSearchParams({ start, end });
    if (locationId) summaryParams.set("location_id", locationId);
    if (paymentMethod) summaryParams.set("payment_method", paymentMethod);
    setLoading(true);
    setError("");
    fetch(`/api/reports/summary?${summaryParams}`, { credentials: "include", signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Não foi possível calcular o relatório.");
        setSummary(body);
      })
      .catch((requestError) => {
        if (requestError.name !== "AbortError") setError(requestError instanceof Error ? requestError.message : "Erro inesperado");
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [start, end, locationId, paymentMethod]);

  async function download(format: "pdf" | "csv") {
    setDownloading(format);
    setError("");
    try {
      const csvType = type === "complete" ? "sales" : type === "financial" ? "expenses" : type;
      const fileParams = new URLSearchParams(params);
      if (format === "csv") fileParams.set("type", csvType);
      const response = await fetch(`/api/reports/${format}?${fileParams}`, { credentials: "include" });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error || "Não foi possível gerar o arquivo.");
      }
      const blob = await response.blob();
      const name = `relatorio-narnia-${type}-${start}-${end}.${format}`;
      if (format === "pdf" && navigator.share) {
        const file = new File([blob], name, { type: "application/pdf" });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ title: "Relatório Nárnia Açaí", files: [file] });
          return;
        }
      }
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = name;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1200);
    } catch (downloadError) {
      if (downloadError instanceof DOMException && downloadError.name === "AbortError") return;
      setError(downloadError instanceof Error ? downloadError.message : "Erro inesperado");
    } finally {
      setDownloading("");
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-narnia-950 via-narnia-800 to-fuchsia-800 p-6 text-white shadow-soft sm:p-8">
        <div className="max-w-3xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold uppercase tracking-[.18em]"><BarChart3 size={15} />Gestão familiar com dados reais</div>
          <h1 className="text-3xl font-black sm:text-4xl">Relatórios profissionais</h1>
          <p className="mt-3 text-sm leading-6 text-white/75 sm:text-base">Resumo na tela e documentos organizados em PDF ou CSV, usando a mesma camada de cálculo.</p>
        </div>
      </header>

      <section className="card grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-6">
        <Field label="Data inicial"><input className="input" type="date" value={start} max={end} onChange={(event) => setStart(event.target.value)} /></Field>
        <Field label="Data final"><input className="input" type="date" value={end} min={start} max={today} onChange={(event) => setEnd(event.target.value)} /></Field>
        <Field label="Local"><select className="input" value={locationId} onChange={(event) => setLocationId(event.target.value)}><option value="">Todos os locais</option>{locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}</select></Field>
        <Field label="Pagamento"><select className="input" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}><option value="">Todos</option>{Object.entries(paymentLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
        <button className="btn-gold self-end" disabled={Boolean(downloading) || loading} onClick={() => void download("pdf")}>{downloading === "pdf" ? <Loader2 className="animate-spin" size={18} /> : <Download size={18} />}Gerar PDF</button>
        <button className="btn-muted self-end" disabled={Boolean(downloading) || loading} onClick={() => void download("csv")}>{downloading === "csv" ? <Loader2 className="animate-spin" size={18} /> : <FileSpreadsheet size={18} />}Exportar CSV</button>
        <p className="text-xs text-narnia-500 sm:col-span-2 xl:col-span-6">Período máximo: 366 dias. Datas calculadas no fuso de Fortaleza.</p>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {types.map((option) => {
          const Icon = option.icon;
          const active = type === option.value;
          return <button type="button" key={option.value} onClick={() => setType(option.value)} aria-pressed={active} className={`card flex min-h-28 items-start gap-4 p-4 text-left ${active ? "border-narnia-500 ring-4 ring-narnia-100" : ""}`}><span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${active ? "bg-narnia-900 text-white" : "bg-narnia-100 text-narnia-700"}`}><Icon size={21} /></span><span><strong className="block">{option.label}</strong><span className="mt-1 block text-xs leading-5 text-narnia-500">{option.description}</span></span></button>;
        })}
      </section>

      {error && <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {loading ? <div className="state-box"><Loader2 className="animate-spin" /><strong>Calculando indicadores...</strong></div> : summary && <ReportSummary summary={summary} />}
    </div>
  );
}

function ReportSummary({ summary }: { summary: Summary }) {
  return <>
    <section className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6"><Metric label="Faturamento" value={money(summary.revenue)} /><Metric label="Resultado" value={money(summary.profit)} /><Metric label="Margem" value={`${summary.margin.toFixed(1)}%`} /><Metric label="Vendas" value={String(summary.salesCount)} /><Metric label="Ticket médio" value={money(summary.averageTicket)} /><Metric label="Canceladas" value={String(summary.cancelledSales)} /></section>
    <section className="grid gap-4 xl:grid-cols-3"><Panel title="Composição financeira" rows={[["Receita bruta", money(summary.gross)], ["Taxas de entrega", money(summary.deliveryFees)], ["Descontos", money(summary.discount)], ["Custos", money(summary.costs)], ["Despesas", money(summary.expenses)], ["Lucro líquido", money(summary.profit)]]} /><Panel title="Formas de pagamento" rows={summary.payments.map((payment) => [paymentLabels[payment.label] || payment.label, money(payment.value)])} /><Panel title="Despesas por categoria" rows={summary.expenseCategories.map((category) => [category.label, money(category.value)])} /></section>
    <section className="grid gap-4 lg:grid-cols-[1.4fr_.6fr]"><div className="card p-5"><h2 className="text-lg font-bold">Produtos com maior saída</h2><div className="mt-4 table-wrap"><table><thead><tr><th>Produto</th><th>Qtd.</th><th>Receita</th><th>Lucro bruto</th></tr></thead><tbody>{summary.topProducts.slice(0, 10).map((product) => <tr key={product.name}><td className="font-semibold">{product.name}</td><td>{Number(product.quantity).toLocaleString("pt-BR")}</td><td>{money(product.revenue)}</td><td>{money(product.profit)}</td></tr>)}</tbody></table></div></div><div className="space-y-4"><Info label="Valor atual do estoque" value={money(summary.stockValue)} /><Info label="Itens abaixo do mínimo" value={String(summary.lowStock)} /><Info label="Itens vendidos" value={Number(summary.itemsSold).toLocaleString("pt-BR")} /></div></section>
  </>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="self-end"><span className="label">{label}</span>{children}</label>; }
function Metric({ label, value }: { label: string; value: string }) { return <article className="card p-4"><p className="text-xs font-bold uppercase tracking-wider text-narnia-500">{label}</p><p className="mt-2 break-words text-xl font-black text-narnia-900">{value}</p></article>; }
function Info({ label, value }: { label: string; value: string }) { return <div className="card p-5"><span className="text-xs text-narnia-500">{label}</span><strong className="mt-2 block text-3xl">{value}</strong></div>; }
function Panel({ title, rows }: { title: string; rows: string[][] }) { return <article className="card p-5"><h2 className="font-bold">{title}</h2><div className="mt-4 space-y-2">{rows.length ? rows.map(([label, value]) => <div key={label} className="flex justify-between gap-4 rounded-xl bg-narnia-50 px-3 py-2 text-sm"><span>{label}</span><strong>{value}</strong></div>) : <p className="text-sm text-narnia-500">Sem dados no período.</p>}</div></article>; }
