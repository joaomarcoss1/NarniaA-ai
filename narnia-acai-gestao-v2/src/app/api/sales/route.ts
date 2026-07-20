import { z } from "zod";
import { ok, routeError, fail } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";

const itemSchema = z.object({
  product_id: z.string().uuid(),
  quantity: z.coerce.number().positive(),
  unit_price: z.coerce.number().nonnegative(),
});
const saleSchema = z.object({
  stock_location_id: z.string().uuid(),
  items: z.array(itemSchema).min(1, "Adicione ao menos um produto."),
  payment_method: z.enum(["pix","cash","debit","credit","other"]),
  discount_amount: z.coerce.number().nonnegative().default(0),
  notes: z.string().trim().max(500).optional(),
  customer_name: z.string().trim().max(120).optional(),
  fulfillment_type: z.enum(["pickup", "delivery"]).default("pickup"),
  delivery_address: z.string().trim().max(300).optional(),
}).superRefine((data, ctx) => {
  if (data.fulfillment_type === "delivery" && !data.delivery_address) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["delivery_address"], message: "Informe o endereço para entrega." });
  }
});

export async function GET() {
  try {
    await requireUser("sales:view");
    const { data, error } = await adminDb()
      .from("sales")
      .select("*,stock_locations(name),app_users!sales_created_by_fkey(display_name),sale_items(*,products(name))")
      .order("sold_at", { ascending: false })
      .limit(200);
    if (error) throw error;
    return ok(data);
  } catch (error) {
    return routeError(error);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser("sales:create");
    const parsed = saleSchema.safeParse(await req.json());
    if (!parsed.success) return fail("Confira os dados da venda.", 422, parsed.error.flatten());
    const { data, error } = await adminDb().rpc("register_sale", {
      p_location_id: parsed.data.stock_location_id,
      p_items: parsed.data.items,
      p_payment_method: parsed.data.payment_method,
      p_discount: parsed.data.discount_amount,
      p_notes: parsed.data.notes || null,
      p_user_id: user.id,
      p_idempotency_key: req.headers.get("x-idempotency-key"),
    });
    if (error) throw error;

    const { error: updateError } = await adminDb()
      .from("sales")
      .update({
        customer_name: parsed.data.customer_name || null,
        fulfillment_type: parsed.data.fulfillment_type,
        delivery_address: parsed.data.fulfillment_type === "delivery" ? parsed.data.delivery_address || null : null,
      })
      .eq("id", data);
    if (updateError) throw updateError;

    return ok({ id: data }, 201);
  } catch (error) {
    return routeError(error);
  }
}
