import { z } from "zod";
import { ok, fail, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";

const schema = z.object({
  stock_location_id: z.string().uuid(),
  product_id: z.string().uuid(),
  adjustment_type: z.enum(["adjustment","loss","damage","expiration"]),
  quantity: z.coerce.number().refine(value => value !== 0, "A quantidade não pode ser zero."),
  description: z.string().trim().min(3).max(300),
});

export async function POST(req: Request) {
  try {
    const user = await requireUser("stock:move");
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return fail("Confira os dados do ajuste.", 422, parsed.error.flatten());
    const { data, error } = await adminDb().rpc("adjust_stock", {
      p_location_id: parsed.data.stock_location_id,
      p_product_id: parsed.data.product_id,
      p_quantity: parsed.data.quantity,
      p_movement_type: parsed.data.adjustment_type,
      p_description: parsed.data.description,
      p_user_id: user.id,
      p_idempotency_key: req.headers.get("x-idempotency-key"),
    });
    if (error) throw error;
    return ok(data, 201);
  } catch (error) {
    return routeError(error);
  }
}
