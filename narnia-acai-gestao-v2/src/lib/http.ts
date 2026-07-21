import { NextResponse } from "next/server";

export function ok(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}
export function fail(message: string, status = 400, details?: unknown) {
  return NextResponse.json({ error: message, details }, { status });
}
export function routeError(error: unknown) {
  const message = error instanceof Error ? error.message : "Erro inesperado.";
  if (message === "UNAUTHORIZED") return fail("Sua sessão expirou. Entre novamente.", 401);
  if (message === "FORBIDDEN") return fail("Você não tem permissão para realizar esta ação.", 403);
  if (/duplicate key|unique constraint/i.test(message)) return fail("Já existe um registro com esse nome ou código.", 409);
  if (/Estoque insuficiente/i.test(message)) return fail(message, 409);
  if (/não encontrad|inativ|cancelad/i.test(message)) return fail(message, 404);
  if (/inválid|obrigat|desconto|novo saldo|motivo|somente vendas concluídas|não pode ser editada/i.test(message)) return fail(message, 422);
  console.error("[API]", error);
  return fail("Não foi possível concluir a operação. Tente novamente.", 500);
}
