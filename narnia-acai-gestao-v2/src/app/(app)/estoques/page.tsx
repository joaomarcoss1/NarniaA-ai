import Link from "next/link";
import { ArrowLeftRight, ClipboardPenLine, PackagePlus } from "lucide-react";
import { StockTable } from "@/components/StockTable";

export default function StockPage(){
 return <div className="space-y-6">
  <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm text-narnia-500">Inventário</p><h1 className="text-2xl font-bold">Estoque detalhado</h1><p className="mt-1 text-sm text-narnia-500">Saldo por produto e por local.</p></div></header>
  <section className="grid gap-3 sm:grid-cols-3"><Link href="/estoques/entrada" className="btn-gold"><PackagePlus size={18}/>Dar entrada</Link><Link href="/estoques/transferencia" className="btn-muted"><ArrowLeftRight size={18}/>Transferir</Link><Link href="/estoques/ajuste" className="btn-muted"><ClipboardPenLine size={18}/>Ajustar / perda</Link></section>
  <StockTable/>
 </div>
}
