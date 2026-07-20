import { z } from "zod";
import { ok, fail, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";

const schema = z.object({
  source_location_id: z.string().uuid(),
  target_location_id: z.string().uuid(),
  product_id: z.string().uuid(),
  quantity: z.coerce.number().positive(),
  description: z.string().trim().max(300).optional(),
});

export async function POST(req: Request) {
  try {
    const user = await requireUser("stock:move");
    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) return fail("Confira os dados da transferência.", 422, parsed.error.flatten());
    const { data, error } = await adminDb().rpc("transfer_stock", {
      p_source_location_id: parsed.data.source_location_id,
      p_target_location_id: parsed.data.target_location_id,
      p_product_id: parsed.data.product_id,
      p_quantity: parsed.data.quantity,
      p_description: parsed.data.description || null,
      p_user_id: user.id,
      p_idempotency_key: req.headers.get("x-idempotency-key"),
    });
    if (error) throw error;
    return ok(data, 201);
  } catch (error) {
    return routeError(error);
  }
}
