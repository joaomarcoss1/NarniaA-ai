import Image from "next/image";
import { LogIn, Sparkles } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";

const errors: Record<string, string> = {
  nome: "Informe o nome cadastrado.",
  acesso: "Usuário não encontrado ou desativado.",
  servidor: "O sistema está temporariamente indisponível. Tente novamente.",
  sessao: "Sua sessão expirou. Entre novamente.",
};

export default async function Login({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  return (
    <main className="relative grid min-h-screen overflow-hidden bg-narnia-cream lg:grid-cols-[1.15fr_.85fr]">
      <div className="absolute inset-x-0 top-0 z-20 h-1.5 bg-gradient-to-r from-narnia-700 via-narnia-gold to-fuchsia-500" />
      <section className="relative hidden overflow-hidden bg-gradient-to-br from-narnia-950 via-narnia-800 to-fuchsia-800 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -left-24 top-10 h-72 w-72 rounded-full bg-fuchsia-400/20 blur-3xl" />
        <div className="absolute -bottom-28 right-0 h-96 w-96 rounded-full bg-amber-300/15 blur-3xl" />
        <div className="relative"><BrandLogo /></div>
        <div className="relative max-w-xl">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-[.16em] text-white/80 backdrop-blur"><Sparkles size={14} /> Gestão familiar e prática</div>
          <h1 className="font-serif text-5xl font-bold leading-tight">Vendas, estoque e resultados em um só lugar.</h1>
          <p className="mt-5 max-w-lg text-lg leading-8 text-white/70">Acesso simples pelo nome cadastrado, ideal para a rotina familiar da Nárnia Açaí.</p>
        </div>
        <p className="relative text-sm text-white/45">Nárnia Açaí Gestão</p>
      </section>
      <section className="relative flex min-h-screen items-center justify-center p-5 sm:p-8">
        <div className="absolute left-1/2 top-16 h-52 w-52 -translate-x-1/2 rounded-full bg-fuchsia-200/30 blur-3xl lg:hidden" />
        <div className="relative w-full max-w-md">
          <div className="mb-8 flex justify-center lg:hidden"><Image src="/brand/narnia-acai-icon.png" alt="Nárnia Açaí" width={92} height={92} priority className="rounded-full shadow-xl shadow-narnia-900/15" /></div>
          <section className="card p-6 sm:p-9">
            <div className="mb-7">
              <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-narnia-800 to-fuchsia-600 text-white shadow-lg shadow-narnia-900/15"><LogIn size={20} /></div>
              <p className="text-sm font-semibold uppercase tracking-[.18em] text-narnia-500">Acesso autorizado</p>
              <h1 className="mt-2 text-3xl font-bold text-narnia-950">Bem-vindo de volta</h1>
              <p className="mt-2 text-sm leading-6 text-narnia-600">Digite somente o nome cadastrado no sistema.</p>
            </div>
            {erro && errors[erro] && <div role="alert" className="mb-4 rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{errors[erro]}</div>}
            <form action="/api/auth/login" method="post" className="space-y-4">
              <div><label className="label" htmlFor="name">Seu nome</label><input className="input" id="name" name="name" autoComplete="name" required minLength={2} autoFocus placeholder="Ex.: João Marcos" /></div>
              <button className="btn-gold w-full">Entrar no sistema</button>
            </form>
            <p className="mt-6 text-center text-xs leading-5 text-narnia-500">Uso exclusivo de pessoas cadastradas pela Nárnia Açaí.</p>
          </section>
        </div>
      </section>
    </main>
  );
}
