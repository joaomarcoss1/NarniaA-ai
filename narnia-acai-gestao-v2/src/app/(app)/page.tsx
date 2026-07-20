import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Boxes, Plus, ReceiptText, ShoppingBag, Sparkles } from "lucide-react";
import { money } from "@/lib/format";
import { adminDb } from "@/lib/supabase";
import { getSessionUser } from "@/lib/session";
import { redirect } from "next/navigation";
import { StatCard } from "@/components/StatCard";

export default async function Dashboard() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const { data, error } = await adminDb().rpc("dashboard_summary");

  if (error) {
    console.error("[dashboard_summary]", error);
  }

  const d = (data ?? {}) as Record<string, number>;

  return (
    <div className="space-y-6 sm:space-y-7">
      <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-narnia-950 via-narnia-800 to-fuchsia-800 p-5 text-white shadow-xl shadow-narnia-900/15 sm:p-7">
        <div className="absolute -right-10 -top-12 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
        <div className="absolute -bottom-20 left-1/3 h-44 w-44 rounded-full bg-amber-300/15 blur-3xl" />
        <div className="relative flex items-center justify-between gap-4">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white/80 backdrop-blur">
              <Sparkles size={14} />
              Visão geral de hoje
            </div>
            <h1 className="text-2xl font-bold sm:text-4xl">Olá, {user.displayName}</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-white/65">
              Acompanhe os números da operação e acesse as ações mais importantes.
            </p>
          </div>
          <Image
            src="/brand/narnia-acai-icon.png"
            alt=""
            width={88}
            height={88}
            priority
            className="hidden rounded-full border border-white/15 bg-white/10 p-1 shadow-2xl sm:block"
          />
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Receita" value={money(d.revenue)} />
        <StatCard label="Despesas" value={money(d.expenses)} />
        <StatCard label="Lucro líquido" value={money(d.profit)} />
        <StatCard label="Estoque baixo" value={String(d.low_stock ?? 0)} />
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[.16em] text-narnia-500">Atalhos</p>
            <h2 className="mt-1 text-xl font-bold text-narnia-950">Ações rápidas</h2>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Link className="card group p-4" href="/vendas/nova">
            <span className="mb-3 grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-fuchsia-500 to-narnia-800 text-white shadow-md">
              <ShoppingBag size={20} />
            </span>
            <strong className="block text-sm sm:text-base">Nova venda</strong>
            <span className="mt-1 flex items-center gap-1 text-xs text-narnia-500">
              Registrar agora <ArrowUpRight size={13} />
            </span>
          </Link>

          <Link className="card group p-4" href="/despesas/nova">
            <span className="mb-3 grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-rose-400 to-red-600 text-white shadow-md">
              <ReceiptText size={20} />
            </span>
            <strong className="block text-sm sm:text-base">Nova despesa</strong>
            <span className="mt-1 flex items-center gap-1 text-xs text-narnia-500">
              Lançar gasto <ArrowUpRight size={13} />
            </span>
          </Link>

          <Link className="card group p-4" href="/estoques/entrada">
            <span className="mb-3 grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-700 text-white shadow-md">
              <Boxes size={20} />
            </span>
            <strong className="block text-sm sm:text-base">Entrada de estoque</strong>
            <span className="mt-1 flex items-center gap-1 text-xs text-narnia-500">
              Atualizar saldo <ArrowUpRight size={13} />
            </span>
          </Link>

          <Link className="card group p-4" href="/produtos">
            <span className="mb-3 grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-600 text-white shadow-md">
              <Plus size={20} />
            </span>
            <strong className="block text-sm sm:text-base">Novo produto</strong>
            <span className="mt-1 flex items-center gap-1 text-xs text-narnia-500">
              Gerenciar catálogo <ArrowUpRight size={13} />
            </span>
          </Link>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="card p-5 sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[.16em] text-narnia-500">Indicador</p>
          <h2 className="mt-2 text-lg font-bold">Faturamento não é lucro</h2>
          <p className="mt-2 text-sm leading-6 text-narnia-600">
            O lucro líquido considera receita, custo histórico dos produtos vendidos e despesas ativas do período.
          </p>
        </div>
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-narnia-950 to-narnia-700 p-5 text-white shadow-xl shadow-narnia-900/15 sm:p-6">
          <div className="absolute -right-10 -top-12 h-36 w-36 rounded-full bg-fuchsia-400/20 blur-2xl" />
          <p className="relative text-sm text-narnia-200">Quantidade total em estoque</p>
          <p className="relative mt-2 text-4xl font-bold">{d.stock_quantity ?? 0}</p>
          <p className="relative mt-2 text-xs text-white/55">Unidades disponíveis em todos os locais</p>
        </div>
      </section>
    </div>
  );
}
