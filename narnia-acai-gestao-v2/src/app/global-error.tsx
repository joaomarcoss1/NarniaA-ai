"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="pt-BR">
      <body className="grid min-h-screen place-items-center bg-[#faf7fb] p-6 text-[#2c1533]">
        <main className="w-full max-w-md rounded-3xl bg-white p-7 text-center shadow-xl">
          <h1 className="text-2xl font-bold">Não foi possível abrir o sistema</h1>
          <p className="mt-3 text-sm text-slate-600">
            Ocorreu uma falha inesperada. Tente novamente; se continuar, verifique os logs do deploy.
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-6 rounded-2xl bg-[#2c1533] px-5 py-3 font-semibold text-white"
          >
            Tentar novamente
          </button>
        </main>
      </body>
    </html>
  );
}
