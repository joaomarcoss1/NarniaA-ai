import { z } from "zod";
import { fail, ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";

const schema = z.object({ stock_location_id: z.string().uuid(), product_id: z.string().uuid(), quantity: z.coerce.number().positive(), description: z.string().trim().max(300).optional() });
export async function POST(request: Request) {
  try {
    const user = await requireUser("stock:move");
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return fail("Confira estoque, produto e quantidade.", 422, parsed.error.flatten());
    const { data, error } = await adminDb().rpc("stock_entry_v2", {
      p_location_id: parsed.data.stock_location_id,
      p_product_id: parsed.data.product_id,
      p_quantity: parsed.data.quantity,
      p_description: parsed.data.description || "Entrada de estoque",
      p_user_id: user.id,
      p_idempotency_key: request.headers.get("x-idempotency-key"),
    });
    if (error) throw error;
    return ok(data, 201);
  } catch (error) { return routeError(error); }
}
