"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2, Loader2, LockKeyhole, ReceiptText, Save, Settings2 } from "lucide-react";
import { apiFetch } from "@/lib/client-api";
import type { AppSettings } from "@/lib/validation";
import { LoadingState, ErrorState } from "./AsyncState";

export function SettingsManager() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const load = useCallback(async () => {
    setState("loading");
    try { setSettings(await apiFetch<AppSettings>("/api/settings")); setState("ready"); } catch { setState("error"); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  if (state === "loading") return <LoadingState label="Carregando configurações..." />;
  if (state === "error" || !settings) return <ErrorState message="Não foi possível carregar as configurações." retry={() => void load()} />;

  const set = <K extends keyof AppSettings, F extends keyof AppSettings[K]>(section: K, field: F, value: AppSettings[K][F]) =>
    setSettings((current) => current ? { ...current, [section]: { ...current[section], [field]: value } } : current);

  async function save(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setMessage("");
    try { setSettings(await apiFetch<AppSettings>("/api/settings", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(settings) })); setMessage("Configurações salvas com sucesso."); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível salvar."); }
    finally { setBusy(false); }
  }

  return <form className="space-y-6" onSubmit={save}>
    <header><p className="text-sm text-narnia-500">Administração</p><h1 className="text-2xl font-bold">Configurações</h1><p className="mt-1 text-sm text-narnia-600">Dados usados no aplicativo, nos comprovantes e nas regras operacionais.</p></header>
    {message && <div className="rounded-2xl border border-narnia-100 bg-white px-4 py-3 text-sm font-medium text-narnia-700">{message}</div>}
    <div className="grid gap-5 xl:grid-cols-2">
      <section className="card p-5 sm:p-6"><div className="mb-5 flex items-center gap-3"><Building2 className="text-narnia-700" /><div><h2 className="font-bold">Empresa</h2><p className="text-xs text-narnia-500">Identificação exibida em documentos.</p></div></div><div className="grid gap-4 sm:grid-cols-2"><div className="sm:col-span-2"><label className="label">Nome</label><input className="input" value={settings.company.name} onChange={(e) => set("company", "name", e.target.value)} required /></div><div><label className="label">Telefone</label><input className="input" value={settings.company.phone} onChange={(e) => set("company", "phone", e.target.value)} /></div><div><label className="label">Documento</label><input className="input" value={settings.company.document} onChange={(e) => set("company", "document", e.target.value)} /></div><div className="sm:col-span-2"><label className="label">Endereço</label><input className="input" value={settings.company.address} onChange={(e) => set("company", "address", e.target.value)} /></div></div></section>
      <section className="card p-5 sm:p-6"><div className="mb-5 flex items-center gap-3"><Settings2 className="text-narnia-700" /><div><h2 className="font-bold">Operação</h2><p className="text-xs text-narnia-500">Regras simples para vendas e estoque.</p></div></div><div className="grid gap-4 sm:grid-cols-2"><div><label className="label">Limite de desconto do operador (%)</label><input className="input" type="number" min="0" max="100" value={settings.operation.operator_discount_limit} onChange={(e) => set("operation", "operator_discount_limit", Number(e.target.value))} /></div><div><label className="label">Taxa de entrega padrão</label><input className="input" type="number" min="0" step="0.01" value={settings.operation.default_delivery_fee} onChange={(e) => set("operation", "default_delivery_fee", Number(e.target.value))} /></div><div><label className="label">Moeda</label><input className="input" value={settings.operation.currency} maxLength={3} onChange={(e) => set("operation", "currency", e.target.value.toUpperCase())} /></div><div><label className="label">Fuso horário</label><input className="input" value={settings.operation.timezone} onChange={(e) => set("operation", "timezone", e.target.value)} /></div></div></section>
      <section className="card p-5 sm:p-6"><div className="mb-5 flex items-center gap-3"><ReceiptText className="text-narnia-700" /><div><h2 className="font-bold">Comprovante</h2><p className="text-xs text-narnia-500">Mensagem exibida no rodapé.</p></div></div><label className="label">Mensagem de agradecimento</label><textarea className="input min-h-28" value={settings.company.receipt_message} onChange={(e) => set("company", "receipt_message", e.target.value)} /></section>
      <section className="card p-5 sm:p-6"><div className="mb-5 flex items-center gap-3"><LockKeyhole className="text-narnia-700" /><div><h2 className="font-bold">Segurança</h2><p className="text-xs text-narnia-500">Sessão e proteção contra tentativas.</p></div></div><div className="grid gap-4 sm:grid-cols-3"><div><label className="label">Sessão (horas)</label><input className="input" type="number" min="1" max="72" value={settings.security.session_hours} onChange={(e) => set("security", "session_hours", Number(e.target.value))} /></div><div><label className="label">Tentativas</label><input className="input" type="number" min="3" max="20" value={settings.security.max_login_attempts} onChange={(e) => set("security", "max_login_attempts", Number(e.target.value))} /></div><div><label className="label">Bloqueio (min)</label><input className="input" type="number" min="1" max="120" value={settings.security.lock_minutes} onChange={(e) => set("security", "lock_minutes", Number(e.target.value))} /></div></div></section>
    </div>
    <div className="flex justify-end"><button className="btn-gold" disabled={busy}>{busy ? <Loader2 className="animate-spin" size={17} /> : <Save size={17} />} Salvar configurações</button></div>
  </form>;
}
