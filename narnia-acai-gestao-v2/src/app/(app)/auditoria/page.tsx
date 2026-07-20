"use client";
import { useEffect, useState } from "react";
import { EmptyState, ErrorState, LoadingState } from "@/components/AsyncState";

type Log={id:string;action:string;entity_type:string;entity_id:string|null;created_at:string;app_users:{display_name:string}|null};
export default function AuditPage(){
 const [logs,setLogs]=useState<Log[]>([]);const [state,setState]=useState<"loading"|"ready"|"error">("loading");
 function load(){setState("loading");fetch("/api/audit").then(async r=>{const b=await r.json();if(!r.ok)throw new Error(b.error);setLogs(b);setState("ready")}).catch(()=>setState("error"))}
 useEffect(load,[]);
 return <div className="space-y-6"><header><p className="text-sm text-narnia-500">Segurança</p><h1 className="text-2xl font-bold">Auditoria</h1><p className="mt-1 text-sm text-narnia-500">Histórico das operações sensíveis do sistema.</p></header>
 {state==="loading"?<LoadingState/>:state==="error"?<ErrorState message="Não foi possível carregar a auditoria." retry={load}/>:logs.length===0?<EmptyState/>:<div className="table-wrap"><table><thead><tr><th>Data</th><th>Usuário</th><th>Ação</th><th>Entidade</th></tr></thead><tbody>{logs.map(l=><tr key={l.id}><td>{new Date(l.created_at).toLocaleString("pt-BR")}</td><td>{l.app_users?.display_name??"Sistema"}</td><td className="font-semibold">{l.action}</td><td>{l.entity_type}</td></tr>)}</tbody></table></div>}</div>
}
