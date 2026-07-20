"use client";
import { useEffect, useState } from "react";
import { EmptyState, ErrorState, LoadingState } from "./AsyncState";

type Row={id:string;quantity:number;min_quantity:number|null;products:{id:string;name:string;unit:string;default_min_stock:number};stock_locations:{id:string;name:string}};
export function StockTable(){
 const [rows,setRows]=useState<Row[]>([]);const [state,setState]=useState<"loading"|"ready"|"error">("loading");const [filter,setFilter]=useState("");
 function load(){setState("loading");fetch("/api/stock").then(async r=>{const b=await r.json();if(!r.ok)throw new Error(b.error);setRows(b);setState("ready")}).catch(()=>setState("error"))}
 useEffect(load,[]);
 if(state==="loading")return <LoadingState label="Carregando saldos..."/>;
 if(state==="error")return <ErrorState message="Os saldos não puderam ser consultados." retry={load}/>;
 const shown=rows.filter(r=>(r.products.name+" "+r.stock_locations.name).toLowerCase().includes(filter.toLowerCase()));
 return <div className="space-y-3"><input className="input max-w-md" placeholder="Buscar produto ou estoque..." value={filter} onChange={e=>setFilter(e.target.value)}/>{shown.length===0?<EmptyState title="Nenhum saldo encontrado"/>:<div className="table-wrap"><table><thead><tr><th>Produto</th><th>Estoque</th><th>Quantidade</th><th>Situação</th></tr></thead><tbody>{shown.map(r=>{const min=Number(r.min_quantity??r.products.default_min_stock);const low=Number(r.quantity)<=min;return <tr key={r.id}><td className="font-semibold">{r.products.name}</td><td>{r.stock_locations.name}</td><td>{r.quantity} {r.products.unit}</td><td><span className={`badge ${low?"bg-red-50 text-red-700":"bg-emerald-50 text-emerald-700"}`}>{low?"Estoque baixo":"Normal"}</span></td></tr>})}</tbody></table></div>}</div>
}
