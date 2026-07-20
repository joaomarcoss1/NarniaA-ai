"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
export function ClientForm({endpoint,children,submitLabel="Salvar",success="Operação realizada com sucesso.",method="POST"}:{endpoint:string;children:React.ReactNode;submitLabel?:string;success?:string;method?:string}){
 const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");const router=useRouter();
 async function submit(e:React.FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;setBusy(true);setMessage("");
  const form=new FormData(e.currentTarget); const body=Object.fromEntries(form.entries());
  try{const r=await fetch(endpoint,{method,headers:{"content-type":"application/json","x-idempotency-key":crypto.randomUUID()},body:JSON.stringify(body)});const j=await r.json();if(!r.ok)throw new Error(j.error||"Erro ao salvar.");setMessage(success);e.currentTarget.reset();router.refresh();}
  catch(err){setMessage(err instanceof Error?err.message:"Erro ao salvar.");}finally{setBusy(false)}
 }
 return <form onSubmit={submit} className="space-y-4">{children}<button disabled={busy} className="btn-gold w-full sm:w-auto">{busy?"Salvando...":submitLabel}</button>{message&&<p role="status" className="text-sm text-narnia-700">{message}</p>}</form>
}
