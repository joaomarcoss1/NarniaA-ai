"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Home, ShoppingBag, Boxes, ReceiptText, MoreHorizontal, LogOut, PackagePlus, Users, BarChart3, Bell, Settings, ShieldCheck } from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import { can, type Permission } from "@/lib/permissions";
import type { Role } from "@/lib/types";

type Item = readonly [string, string, React.ComponentType<{size?: number}>, Permission?];
const main: Item[] = [
  ["/", "Início", Home, "dashboard:view"],
  ["/vendas", "Vendas", ShoppingBag, "sales:view"],
  ["/estoques", "Estoque", Boxes, "stock:view"],
  ["/despesas", "Despesas", ReceiptText, "expenses:view"],
  ["/mais", "Mais", MoreHorizontal],
];
const all: Item[] = [
  ...main.slice(0,4),
  ["/produtos","Produtos",PackagePlus,"products:manage"],
  ["/relatorios","Relatórios",BarChart3,"reports:view"],
  ["/alertas","Alertas",Bell,"stock:view"],
  ["/usuarios","Usuários",Users,"users:manage"],
  ["/auditoria","Auditoria",ShieldCheck,"audit:view"],
  ["/configuracoes","Configurações",Settings,"settings:manage"],
];

export function AppShell({children,user}:{children:React.ReactNode;user:{displayName:string;role:Role}}) {
  const path = usePathname();
  const router = useRouter();
  const visibleAll = all.filter(([, , , permission]) => !permission || can(user.role, permission));
  const visibleMain = main.filter(([, , , permission]) => !permission || can(user.role, permission));

  async function leave() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  const navLink = ([href,label,Icon]: Item, mobile = false) => (
    <Link key={href} href={href} aria-current={path===href||path.startsWith(href+"/")?"page":undefined}
      className={mobile
        ? `flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-[11px] ${path===href||path.startsWith(href+"/")?"text-narnia-900":"text-narnia-500"}`
        : `flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium ${path===href||path.startsWith(href+"/")?"bg-narnia-900 text-white":"text-narnia-700 hover:bg-narnia-50"}`}>
      <Icon size={mobile?21:19}/><span>{label}</span>
    </Link>
  );

  return <div className="min-h-screen lg:flex">
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 border-r border-narnia-100 bg-white p-5 lg:block">
      <BrandLogo/>
      <nav aria-label="Navegação principal" className="mt-8 space-y-1">{visibleAll.map(i=>navLink(i))}</nav>
      <button onClick={leave} className="absolute bottom-5 left-5 right-5 flex items-center gap-2 rounded-xl px-3 py-3 text-sm text-narnia-700 hover:bg-narnia-50"><LogOut size={18}/>Sair</button>
    </aside>
    <div className="min-w-0 flex-1 lg:ml-64">
      <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-narnia-100 bg-white/90 px-4 backdrop-blur lg:px-8">
        <div className="lg:hidden"><BrandLogo compact/></div>
        <div className="hidden text-sm text-narnia-600 lg:block">Nárnia Açaí Gestão</div>
        <div className="flex items-center gap-3">
          <div className="text-right"><div className="text-sm font-semibold">{user.displayName}</div><div className="text-xs text-narnia-500">{user.role==="admin"?"Administrador":"Operador"}</div></div>
          <button onClick={leave} aria-label="Sair do sistema" className="rounded-xl p-2 text-narnia-700 hover:bg-narnia-50 lg:hidden"><LogOut size={20}/></button>
        </div>
      </header>
      <main className="p-4 pb-28 lg:p-8">{children}</main>
    </div>
    <nav aria-label="Navegação móvel" className="safe-bottom fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-narnia-100 bg-white px-1 pt-2 lg:hidden">{visibleMain.map(i=>navLink(i,true))}</nav>
  </div>;
}
