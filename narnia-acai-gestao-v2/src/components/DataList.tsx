"use client";import { useEffect,useState } from "react";
export function DataList<T>({endpoint,render,empty="Nenhum registro encontrado."}:{endpoint:string;render:(item:T)=>React.ReactNode;empty?:string}){const [data,setData]=useState<T[]|null>(null);const [error,setError]=useState("");
 useEffect(()=>{fetch(endpoint).then(async r=>{const j=await r.json();if(!r.ok)throw new Error(j.error);setData(j)}).catch(e=>setError(e.message))},[endpoint]);
 if(error)return <div className="card p-5 text-sm">{error}</div>;if(!data)return <div className="card animate-pulse p-8 text-sm text-narnia-500">Carregando...</div>;if(!data.length)return <div className="card p-8 text-center text-sm text-narnia-500">{empty}</div>;return <div className="space-y-3">{data.map(render)}</div>}
