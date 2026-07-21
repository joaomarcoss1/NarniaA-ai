import { z } from "zod";
import { fail, ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";

const schema = z.object({
  quantity: z.coerce.number().nonnegative(),
  reason: z.string().trim().min(3).max(300),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser("stock:set");
    const { id } = await params;
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return fail("Confira o novo saldo e o motivo.", 422, parsed.error.flatten());

    const { data, error } = await adminDb().rpc("set_stock_balance_v1", {
      p_stock_level_id: id,
      p_new_quantity: parsed.data.quantity,
      p_reason: parsed.data.reason,
      p_user_id: user.id,
      p_idempotency_key: request.headers.get("x-idempotency-key"),
    });
    if (error) throw error;
    return ok({ id: data });
  } catch (error) {
    return routeError(error);
  }
}
