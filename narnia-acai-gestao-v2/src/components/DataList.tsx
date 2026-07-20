"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Inbox, LoaderCircle, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { ApiError, apiFetch } from "@/lib/client-api";

type Props<T> = {
  endpoint: string;
  render: (item: T) => React.ReactNode;
  empty?: string;
};

export function DataList<T>({ endpoint, render, empty = "Nenhum registro encontrado." }: Props<T>) {
  const router = useRouter();
  const [data, setData] = useState<T[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const body = await apiFetch<unknown>(endpoint);
      setData(Array.isArray(body) ? (body as T[]) : []);
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.status === 401) {
        router.replace("/login");
        router.refresh();
        return;
      }
      setError(requestError instanceof Error ? requestError.message : "Erro inesperado.");
    }
  }, [endpoint, router]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) {
    return (
      <div className="state-box border-red-100 bg-red-50/70 text-red-800">
        <AlertTriangle size={28} />
        <strong>Não foi possível carregar</strong>
        <span>{error}</span>
        <button type="button" className="btn-muted mt-1" onClick={() => void load()}>
          <RefreshCw size={17} />
          Tentar novamente
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="state-box">
        <LoaderCircle className="animate-spin text-narnia-600" size={28} />
        <strong>Carregando informações</strong>
        <span>Aguarde só um instante.</span>
      </div>
    );
  }

  if (!data.length) {
    return (
      <div className="state-box">
        <Inbox className="text-narnia-500" size={30} />
        <strong>{empty}</strong>
      </div>
    );
  }

  return <div className="stagger-list space-y-3">{data.map(render)}</div>;
}
