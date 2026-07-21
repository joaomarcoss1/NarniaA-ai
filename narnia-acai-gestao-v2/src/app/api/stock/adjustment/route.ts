import { z } from "zod";
import { fail, ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";

const schema = z.object({
  stock_location_id: z.string().uuid(),
  product_id: z.string().uuid(),
  adjustment_type: z.enum(["adjustment", "loss", "damage", "expiration"]),
  direction: z.enum(["add", "remove"]).default("remove"),
  quantity: z.coerce.number().positive(),
  description: z.string().trim().min(3).max(300),
}).superRefine((data, ctx) => {
  if (data.adjustment_type !== "adjustment" && data.direction !== "remove") ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["direction"], message: "Perdas somente podem retirar estoque." });
});

export async function POST(request: Request) {
  try {
    const user = await requireUser("stock:move");
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return fail("Confira os dados do ajuste.", 422, parsed.error.flatten());
    const { data, error } = await adminDb().rpc("adjust_stock_v2", {
      p_location_id: parsed.data.stock_location_id,
      p_product_id: parsed.data.product_id,
      p_quantity: parsed.data.quantity,
      p_movement_type: parsed.data.adjustment_type,
      p_direction: parsed.data.adjustment_type === "adjustment" ? parsed.data.direction : "remove",
      p_description: parsed.data.description,
      p_user_id: user.id,
      p_idempotency_key: request.headers.get("x-idempotency-key"),
    });
    if (error) throw error;
    return ok(data, 201);
  } catch (error) { return routeError(error); }
}
