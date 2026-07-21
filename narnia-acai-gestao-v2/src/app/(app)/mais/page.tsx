import Link from "next/link";
import { BarChart3, Bell, Boxes, PackagePlus, ScrollText, Settings, ShieldCheck, Users } from "lucide-react";
import { can, type Permission } from "@/lib/permissions";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const options: Array<{
  href: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ size?: number }>;
  permission: Permission;
}> = [
  { href: "/produtos", title: "Produtos", description: "Cadastro, preços, custos e margens.", icon: PackagePlus, permission: "products:manage" },
  { href: "/relatorios", title: "Relatórios", description: "PDFs, CSV e indicadores do período.", icon: BarChart3, permission: "reports:view" },
  { href: "/alertas", title: "Alertas", description: "Itens abaixo do estoque mínimo.", icon: Bell, permission: "stock:view" },
  { href: "/estoques/movimentos", title: "Movimentos", description: "Histórico de entradas, saídas e transferências.", icon: ScrollText, permission: "stock:view" },
  { href: "/estoques", title: "Locais e saldos", description: "Estoques ativos e quantidades disponíveis.", icon: Boxes, permission: "stock:view" },
  { href: "/usuarios", title: "Usuários", description: "Perfis, nomes, sessões e acessos.", icon: Users, permission: "users:manage" },
  { href: "/auditoria", title: "Auditoria", description: "Rastreabilidade das ações importantes.", icon: ShieldCheck, permission: "audit:view" },
  { href: "/configuracoes", title: "Configurações", description: "Empresa, operação, segurança e comprovantes.", icon: Settings, permission: "settings:manage" },
];

export default async function MorePage() {
  const user = await requireUser();
  const visible = options.filter((item) => can(user.role, item.permission));

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm text-narnia-500">Nárnia Açaí Gestão</p>
        <h1 className="text-2xl font-bold">Mais opções</h1>
        <p className="mt-1 text-sm text-narnia-500">Acesse somente os módulos liberados para o seu perfil.</p>
      </header>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map(({ href, title, description, icon: Icon }) => (
          <Link key={href} className="card group flex items-start gap-4 p-5 transition hover:-translate-y-0.5 hover:border-narnia-300 hover:shadow-lg" href={href}>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-narnia-100 text-narnia-800 transition group-hover:bg-narnia-800 group-hover:text-white">
              <Icon size={20} />
            </span>
            <span className="min-w-0">
              <strong className="block">{title}</strong>
              <span className="mt-1 block text-sm leading-relaxed text-narnia-500">{description}</span>
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
