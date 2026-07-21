"use client";

import { useCallback, useEffect, useState } from "react";
import { KeyRound, Loader2, Power, RefreshCw, Shield, UserPlus } from "lucide-react";
import { apiFetch } from "@/lib/client-api";
import { dateTime } from "@/lib/format";
import { EmptyState, ErrorState, LoadingState } from "./AsyncState";

type User = { id: string; display_name: string; role: "admin" | "operator"; is_active: boolean; last_login_at: string | null; created_at: string };

export function UserManager() {
  const [users, setUsers] = useState<User[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const load = useCallback(async () => {
    setState("loading");
    try { setUsers(await apiFetch<User[]>("/api/users")); setState("ready"); } catch { setState("error"); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy("new"); setMessage("");
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    try {
      await apiFetch("/api/users", { method: "POST", body: JSON.stringify(values), headers: { "content-type": "application/json" } });
      form.reset(); setMessage("Usuário criado com sucesso."); await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível criar o usuário."); }
    finally { setBusy(null); }
  }

  async function update(id: string, body: Record<string, unknown>) {
    setBusy(id); setMessage("");
    try { await apiFetch(`/api/users/${id}`, { method: "PATCH", body: JSON.stringify(body), headers: { "content-type": "application/json" } }); await load(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível atualizar o usuário."); }
    finally { setBusy(null); }
  }

  return <div className="grid gap-6 xl:grid-cols-[1fr_390px]">
    <section className="space-y-4">
      <header><p className="text-sm text-narnia-500">Administração</p><h1 className="text-2xl font-bold">Usuários</h1><p className="mt-1 text-sm text-narnia-600">Gerencie perfis, PINs e sessões de acesso.</p></header>
      {message && <div className="rounded-2xl border border-narnia-100 bg-white px-4 py-3 text-sm text-narnia-700">{message}</div>}
      {state === "loading" && <LoadingState />}{state === "error" && <ErrorState message="Não foi possível carregar os usuários." retry={() => void load()} />}{state === "ready" && !users.length && <EmptyState />}
      {state === "ready" && <div className="space-y-3">{users.map((user) => <article key={user.id} className="card p-4 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><div className="flex items-center gap-2"><strong>{user.display_name}</strong><span className={`badge ${user.role === "admin" ? "bg-narnia-100 text-narnia-800" : "bg-sky-50 text-sky-700"}`}>{user.role === "admin" ? "Administrador" : "Operador"}</span></div><p className="mt-1 text-xs text-narnia-500">Último acesso: {user.last_login_at ? dateTime(user.last_login_at) : "Ainda não acessou"}</p></div><span className={`badge ${user.is_active ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-600"}`}>{user.is_active ? "Ativo" : "Inativo"}</span></div>
        <div className="mt-4 grid gap-2 sm:grid-cols-3"><button className="btn-muted" disabled={busy === user.id} onClick={() => void update(user.id, { role: user.role === "admin" ? "operator" : "admin" })}><Shield size={16} /> Alterar perfil</button><button className="btn-muted" disabled={busy === user.id} onClick={() => { const pin = window.prompt("Digite o novo PIN com 4 a 6 números:"); if (pin) void update(user.id, { pin, revoke_sessions: true }); }}><KeyRound size={16} /> Redefinir PIN</button><button className="btn-muted" disabled={busy === user.id} onClick={() => void update(user.id, { is_active: !user.is_active, revoke_sessions: true })}>{busy === user.id ? <Loader2 className="animate-spin" size={16} /> : <Power size={16} />} {user.is_active ? "Desativar" : "Reativar"}</button></div>
        <button className="mt-2 text-xs font-semibold text-narnia-600 underline" disabled={busy === user.id} onClick={() => void update(user.id, { revoke_sessions: true })}><RefreshCw className="mr-1 inline" size={13} />Encerrar sessões abertas</button>
      </article>)}</div>}
    </section>
    <aside className="card h-fit p-5 sm:p-6"><div className="mb-4 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-2xl bg-narnia-100 text-narnia-800"><UserPlus size={19} /></span><div><h2 className="font-bold">Novo usuário</h2><p className="text-xs text-narnia-500">O PIN poderá ser alterado depois.</p></div></div><form className="space-y-4" onSubmit={create}><div><label className="label" htmlFor="display_name">Nome completo</label><input className="input" id="display_name" name="display_name" required minLength={2} /></div><div><label className="label" htmlFor="role">Função</label><select className="input" id="role" name="role" defaultValue="operator"><option value="operator">Operador</option><option value="admin">Administrador</option></select></div><div><label className="label" htmlFor="pin">PIN inicial</label><input className="input" id="pin" name="pin" type="password" inputMode="numeric" pattern="[0-9]{4,6}" minLength={4} maxLength={6} required /></div><button className="btn-gold w-full" disabled={busy === "new"}>{busy === "new" ? <Loader2 className="animate-spin" size={17} /> : <UserPlus size={17} />} Criar usuário</button></form></aside>
  </div>;
}
