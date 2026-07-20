import Link from "next/link";
import { ArrowLeftRight, ClipboardPenLine, PackagePlus } from "lucide-react";
import { StockWorkspace } from "@/components/StockWorkspace";

export default function StockPage() {
  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm text-narnia-500">Inventário</p>
        <h1 className="text-2xl font-bold">Estoque detalhado</h1>
        <p className="mt-1 text-sm text-narnia-500">Gerencie os locais e acompanhe o saldo de cada produto.</p>
      </header>
      <section className="grid gap-3 sm:grid-cols-3">
        <Link href="/estoques/entrada" className="btn-gold"><PackagePlus size={18} />Dar entrada</Link>
        <Link href="/estoques/transferencia" className="btn-muted"><ArrowLeftRight size={18} />Transferir</Link>
        <Link href="/estoques/ajuste" className="btn-muted"><ClipboardPenLine size={18} />Ajustar / perda</Link>
      </section>
      <StockWorkspace />
    </div>
  );
}
