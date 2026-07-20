"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { apiFetch } from "@/lib/client-api";

type Props = {
  endpoint: string;
  children: React.ReactNode;
  submitLabel?: string;
  success?: string;
  method?: string;
};

export function ClientForm({
  endpoint,
  children,
  submitLabel = "Salvar",
  success = "Operação realizada com sucesso.",
  method = "POST",
}: Props) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const router = useRouter();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const formElement = event.currentTarget;
    const body = Object.fromEntries(new FormData(formElement).entries());
    setBusy(true);
    setMessage(null);

    try {
      await apiFetch(endpoint, {
        method,
        headers: {
          "content-type": "application/json",
          "x-idempotency-key": crypto.randomUUID(),
        },
        body: JSON.stringify(body),
      });
      formElement.reset();
      setMessage({ kind: "success", text: success });
      router.refresh();
    } catch (error) {
      setMessage({
        kind: "error",
        text: error instanceof Error ? error.message : "Não foi possível salvar. Tente novamente.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate={false}>
      {children}
      <button disabled={busy} className="btn-gold w-full sm:w-auto">
        {busy && <LoaderCircle className="animate-spin" size={18} />}
        {busy ? "Salvando..." : submitLabel}
      </button>
      {message && (
        <p role="status" className={`form-message ${message.kind === "error" ? "form-message--error" : "form-message--success"}`}>
          {message.text}
        </p>
      )}
    </form>
  );
}
