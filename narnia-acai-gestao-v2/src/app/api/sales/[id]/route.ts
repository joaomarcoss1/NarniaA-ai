import { z } from "zod";
import { fail, ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";

const itemSchema = z.object({
  product_id: z.string().uuid(),
  quantity: z.coerce.number().positive(),
  unit_price: z.coerce.number().nonnegative(),
});

const editSchema = z.object({
  stock_location_id: z.string().uuid(),
  items: z.array(itemSchema).min(1, "Adicione ao menos um produto."),
  payment_method: z.enum(["pix", "cash", "debit", "credit", "other"]),
  discount_amount: z.coerce.number().nonnegative().default(0),
  notes: z.string().trim().max(500).nullable().optional(),
  customer_name: z.string().trim().max(120).nullable().optional(),
  customer_phone: z.string().trim().max(30).nullable().optional(),
  fulfillment_type: z.enum(["pickup", "delivery"]),
  delivery_address: z.string().trim().max(300).nullable().optional(),
  delivery_fee: z.coerce.number().nonnegative().default(0),
  amount_received: z.coerce.number().nonnegative().nullable().optional(),
  sold_at: z.string().datetime().nullable().optional(),
  reason: z.string().trim().min(3).max(300),
}).superRefine((data, ctx) => {
  if (data.fulfillment_type === "delivery" && !data.delivery_address) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["delivery_address"],
      message: "Informe o endereço para entrega.",
    });
  }
  if (new Set(data.items.map((item) => item.product_id)).size !== data.items.length) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["items"],
      message: "O mesmo produto não pode aparecer duas vezes.",
    });
  }
  const gross = data.items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
  if (data.discount_amount > gross) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["discount_amount"],
      message: "O desconto não pode ser maior que o subtotal.",
    });
  }
});

const deleteSchema = z.object({
  reason: z.string().trim().min(3).max(300),
});

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser("sales:view");
    const { id } = await params;
    let query = adminDb()
      .from("sales")
      .select("*,stock_locations(name),app_users!sales_created_by_fkey(display_name),cancelled_user:app_users!sales_cancelled_by_fkey(display_name),deleted_user:app_users!sales_deleted_by_fkey(display_name),sale_items(*,products(id,name,flavor,size_label,sale_price))")
      .eq("id", id);
    if (user.role === "operator") query = query.eq("created_by", user.id).eq("is_deleted", false);
    const { data, error } = await query.single();
    if (error) throw error;
    if (user.role !== "admin") {
      const safe = { ...data } as Record<string, unknown>;
      delete safe.total_cost;
      return ok(safe);
    }
    return ok(data);
  } catch (error) {
    return routeError(error);
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser("sales:edit");
    const { id } = await params;
    const parsed = editSchema.safeParse(await request.json());
    if (!parsed.success) return fail("Confira os dados da venda.", 422, parsed.error.flatten());

    const { data, error } = await adminDb().rpc("update_sale_v1", {
      p_sale_id: id,
      p_location_id: parsed.data.stock_location_id,
      p_items: parsed.data.items,
      p_payment_method: parsed.data.payment_method,
      p_discount: parsed.data.discount_amount,
      p_notes: parsed.data.notes || null,
      p_customer_name: parsed.data.customer_name || null,
      p_customer_phone: parsed.data.customer_phone || null,
      p_fulfillment_type: parsed.data.fulfillment_type,
      p_delivery_address: parsed.data.delivery_address || null,
      p_delivery_fee: parsed.data.fulfillment_type === "delivery" ? parsed.data.delivery_fee : 0,
      p_amount_received: parsed.data.payment_method === "cash" ? parsed.data.amount_received ?? null : null,
      p_sold_at: parsed.data.sold_at || null,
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

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser("sales:delete");
    const { id } = await params;
    const parsed = deleteSchema.safeParse(await request.json());
    if (!parsed.success) return fail("Informe o motivo da exclusão.", 422, parsed.error.flatten());

    const { data, error } = await adminDb().rpc("delete_sale_v1", {
      p_sale_id: id,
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
