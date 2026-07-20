"use client";
import { AlertTriangle, Inbox, LoaderCircle } from "lucide-react";

export function LoadingState({ label = "Carregando..." }: { label?: string }) {
  return <div className="state-box"><LoaderCircle className="animate-spin" size={22}/><span>{label}</span></div>;
}
export function EmptyState({ title = "Nenhum registro encontrado", text }: { title?: string; text?: string }) {
  return <div className="state-box"><Inbox size={24}/><strong>{title}</strong>{text && <span>{text}</span>}</div>;
}
export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return <div className="state-box text-red-700"><AlertTriangle size={24}/><strong>Não foi possível carregar</strong><span>{message}</span>{retry && <button className="btn-muted" onClick={retry}>Tentar novamente</button>}</div>;
}
