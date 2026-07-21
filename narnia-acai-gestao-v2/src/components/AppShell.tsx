"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  Boxes,
  ChevronRight,
  Home,
  LogOut,
  MoreHorizontal,
  PackagePlus,
  ReceiptText,
  ScrollText,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Users,
} from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import { MobileLaunch } from "./MobileLaunch";
import { can, type Permission } from "@/lib/permissions";
import type { Role } from "@/lib/types";

type Item = readonly [
  string,
  string,
  React.ComponentType<{ size?: number; strokeWidth?: number }>,
  Permission?
];

const main: Item[] = [
  ["/", "Início", Home, "dashboard:view"],
  ["/vendas", "Vendas", ShoppingBag, "sales:view"],
  ["/estoques", "Estoque", Boxes, "stock:view"],
  ["/despesas", "Despesas", ReceiptText, "expenses:view"],
  ["/mais", "Mais", MoreHorizontal],
];

const all: Item[] = [
  ...main.slice(0, 4),
  ["/produtos", "Produtos", PackagePlus, "products:manage"],
  ["/relatorios", "Relatórios", BarChart3, "reports:view"],
  ["/alertas", "Alertas", Bell, "stock:view"],
  ["/estoques/movimentos", "Movimentos", ScrollText, "stock:view"],
  ["/usuarios", "Usuários", Users, "users:manage"],
  ["/auditoria", "Auditoria", ShieldCheck, "audit:view"],
  ["/configuracoes", "Configurações", Settings, "settings:manage"],
];

export function AppShell({
  children,
  user,
}: {
  children: React.ReactNode;
  user: { displayName: string; role: Role };
}) {
  const path = usePathname();
  const router = useRouter();
  const visibleAll = all.filter(([, , , permission]) => !permission || can(user.role, permission));
  const visibleMain = main.filter(([, , , permission]) => !permission || can(user.role, permission));

  async function leave() {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    router.replace("/login");
    router.refresh();
  }

  const isActive = (href: string) =>
    href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);

  const navLink = ([href, label, Icon]: Item, mobile = false) => {
    const active = isActive(href);

    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={
          mobile
            ? `mobile-nav-item ${active ? "mobile-nav-item--active" : ""}`
            : `desktop-nav-item ${active ? "desktop-nav-item--active" : ""}`
        }
      >
        {mobile && active && <span className="mobile-nav-indicator" />}
        <Icon size={mobile ? 21 : 19} strokeWidth={active ? 2.5 : 2} />
        <span>{label}</span>
        {!mobile && <ChevronRight className="ml-auto opacity-35" size={15} />}
      </Link>
    );
  };

  return (
    <div className="min-h-screen lg:flex">
      <MobileLaunch />

      <aside className="fixed inset-y-0 left-0 z-20 hidden w-72 overflow-hidden border-r border-white/60 bg-white/90 shadow-[20px_0_60px_rgba(44,21,51,.05)] backdrop-blur-xl lg:flex lg:flex-col">
        <div className="absolute -left-16 -top-16 h-44 w-44 rounded-full bg-fuchsia-200/35 blur-3xl" />
        <div className="relative flex min-h-0 flex-1 flex-col p-5 pb-3">
          <BrandLogo />
          <div className="mt-7 rounded-2xl bg-gradient-to-br from-narnia-950 via-narnia-800 to-fuchsia-800 p-4 text-white shadow-lg shadow-narnia-900/15">
            <p className="text-xs uppercase tracking-[.18em] text-white/60">Sessão ativa</p>
            <p className="mt-1 truncate font-semibold">{user.displayName}</p>
            <p className="mt-1 text-xs text-white/70">
              {user.role === "admin" ? "Administrador" : "Operador"}
            </p>
          </div>
          <nav aria-label="Navegação principal" className="sidebar-scroll mt-6 min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
            {visibleAll.map((item) => navLink(item))}
          </nav>
        </div>

        <button
          onClick={leave}
          className="mx-5 mb-5 flex shrink-0 items-center gap-2 rounded-2xl border border-narnia-100 bg-white px-4 py-3 text-sm font-semibold text-narnia-700 transition hover:bg-narnia-50 hover:shadow-md"
        >
          <LogOut size={18} />
          Sair
        </button>
      </aside>

      <div className="min-w-0 flex-1 lg:ml-72">
        <header className="mobile-header sticky top-0 z-20 flex min-h-16 items-center justify-between px-4 py-2 lg:min-h-20 lg:px-8">
          <div className="lg:hidden">
            <BrandLogo compact />
          </div>
          <div className="hidden lg:block">
            <p className="text-xs font-semibold uppercase tracking-[.2em] text-narnia-500">
              Nárnia Açaí
            </p>
            <p className="text-sm font-semibold text-narnia-900">Painel de gestão</p>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="hidden text-right sm:block">
              <div className="max-w-40 truncate text-sm font-semibold">{user.displayName}</div>
              <div className="text-xs text-narnia-500">
                {user.role === "admin" ? "Administrador" : "Operador"}
              </div>
            </div>
            <div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-narnia-700 to-fuchsia-500 text-sm font-bold text-white shadow-md shadow-narnia-900/15">
              {user.displayName.trim().charAt(0).toUpperCase()}
            </div>
            <button
              onClick={leave}
              aria-label="Sair do sistema"
              className="rounded-xl p-2 text-narnia-700 transition active:scale-90 lg:hidden"
            >
              <LogOut size={20} />
            </button>
          </div>
        </header>

        <main key={path} className="page-enter p-4 pb-32 sm:p-5 lg:p-8 lg:pb-8">
          {children}
        </main>
      </div>

      <nav
        aria-label="Navegação móvel"
        className="mobile-nav safe-bottom fixed inset-x-3 bottom-3 z-30 grid grid-cols-5 lg:hidden"
      >
        {visibleMain.map((item) => navLink(item, true))}
      </nav>
    </div>
  );
}
