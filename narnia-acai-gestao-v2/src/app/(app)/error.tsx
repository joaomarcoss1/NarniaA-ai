"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[AppError]", error);
  }, [error]);

  return (
    <section className="mx-auto max-w-xl">
      <div className="state-box min-h-72 border-red-100 bg-red-50/70 text-red-800">
        <AlertTriangle size={34} />
        <h1 className="text-xl font-bold">Algo não saiu como esperado</h1>
        <p className="max-w-md leading-6">
          A tela encontrou uma falha temporária. Tente carregar novamente sem perder sua sessão.
        </p>
        {error.digest && <p className="text-xs opacity-60">Código: {error.digest}</p>}
        <button type="button" className="btn-muted mt-2" onClick={reset}>
          <RefreshCw size={17} />
          Tentar novamente
        </button>
      </div>
    </section>
  );
}
