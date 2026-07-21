import Link from "next/link";
import { ArrowLeftRight, ClipboardPenLine, PackagePlus, ScrollText } from "lucide-react";
import { StockWorkspace } from "@/components/StockWorkspace";
import { getSessionUser } from "@/lib/session";

export default async function StockPage() {
  const user = await getSessionUser();
  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm text-narnia-500">Inventário</p>
        <h1 className="text-2xl font-bold">Estoque detalhado</h1>
        <p className="mt-1 text-sm text-narnia-500">Gerencie os locais e acompanhe o saldo de cada produto.</p>
      </header>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Link href="/estoques/entrada" className="btn-gold"><PackagePlus size={18} />Dar entrada</Link>
        <Link href="/estoques/transferencia" className="btn-muted"><ArrowLeftRight size={18} />Transferir</Link>
        <Link href="/estoques/ajuste" className="btn-muted"><ClipboardPenLine size={18} />Ajustar / perda</Link>
        <Link href="/estoques/movimentos" className="btn-muted"><ScrollText size={18} />Ver histórico</Link>
      </section>
      <StockWorkspace isAdmin={user?.role === "admin"} />
    </div>
  );
}
