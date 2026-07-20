"use client";

import { Download, Loader2, MessageCircle } from "lucide-react";
import { useState } from "react";

type Props = {
  saleId: string;
  customerName?: string | null;
  compact?: boolean;
};

export function ShareReceiptButton({ saleId, customerName, compact = false }: Props) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function getReceipt() {
    const response = await fetch(`/api/sales/${saleId}/receipt`, { credentials: "include" });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new Error(body?.error || "Não foi possível gerar o comprovante.");
    }
    return response.blob();
  }

  async function share() {
    setBusy(true);
    setMessage("");
    try {
      const blob = await getReceipt();
      const file = new File([blob], `comprovante-narnia-${saleId.slice(0, 8)}.pdf`, { type: "application/pdf" });
      const text = `Olá${customerName ? `, ${customerName}` : ""}! Segue o comprovante da sua compra na Nárnia Açaí. Obrigado pela preferência! 💜`;

      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: "Comprovante Nárnia Açaí", text, files: [file] });
        return;
      }

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = file.name;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n\nO comprovante em PDF foi baixado no seu dispositivo para envio.`)}`, "_blank", "noopener,noreferrer");
      setMessage("PDF baixado. Anexe-o à conversa aberta no WhatsApp.");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setMessage(error instanceof Error ? error.message : "Não foi possível compartilhar.");
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    setBusy(true);
    setMessage("");
    try {
      const blob = await getReceipt();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `comprovante-narnia-${saleId.slice(0, 8)}.pdf`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível baixar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={compact ? "flex flex-wrap justify-end gap-2" : "space-y-2"}>
      <button
        type="button"
        onClick={share}
        disabled={busy}
        className={compact ? "inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60" : "btn w-full bg-emerald-600 text-white hover:bg-emerald-700"}
      >
        {busy ? <Loader2 size={17} className="animate-spin" /> : <MessageCircle size={17} />}
        WhatsApp
      </button>
      {!compact && (
        <button type="button" onClick={download} disabled={busy} className="btn-muted w-full">
          <Download size={17} /> Baixar PDF
        </button>
      )}
      {message && <p className="w-full text-xs text-narnia-600">{message}</p>}
    </div>
  );
}
