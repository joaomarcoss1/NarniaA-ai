import { z } from "zod";
import { fail, ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";

const itemSchema = z.object({ product_id: z.string().uuid(), quantity: z.coerce.number().positive() });
const saleSchema = z.object({
  stock_location_id: z.string().uuid(),
  items: z.array(itemSchema).min(1, "Adicione ao menos um produto."),
  payment_method: z.enum(["pix", "cash", "debit", "credit", "other"]),
  discount_amount: z.coerce.number().nonnegative().default(0),
  notes: z.string().trim().max(500).optional(),
  customer_name: z.string().trim().max(120).optional(),
  customer_phone: z.string().trim().max(30).optional(),
  fulfillment_type: z.enum(["pickup", "delivery"]).default("pickup"),
  delivery_address: z.string().trim().max(300).optional(),
  delivery_fee: z.coerce.number().nonnegative().default(0),
  amount_received: z.coerce.number().nonnegative().nullable().optional(),
}).superRefine((data, ctx) => {
  if (data.fulfillment_type === "delivery" && !data.delivery_address) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["delivery_address"], message: "Informe o endereço para entrega." });
  }
  if (new Set(data.items.map((item) => item.product_id)).size !== data.items.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["items"], message: "O mesmo produto não pode aparecer duas vezes." });
  }
});

export async function GET(request: Request) {
  try {
    const user = await requireUser("sales:view");
    const url = new URL(request.url);
    const search = url.searchParams.get("search")?.trim();
    const status = url.searchParams.get("status");
    const payment = url.searchParams.get("payment_method");
    const location = url.searchParams.get("location_id");
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 100), 1), 200);

    let query = adminDb()
      .from("sales")
      .select("id,stock_location_id,status,is_deleted,deleted_at,deletion_reason,gross_amount,discount_amount,delivery_fee,net_amount,payment_method,notes,sold_at,customer_name,customer_phone,fulfillment_type,delivery_address,amount_received,change_amount,cancelled_at,cancellation_reason,stock_locations(name),app_users!sales_created_by_fkey(display_name),sale_items(id,quantity,unit_price,subtotal,products(id,name,flavor,size_label,sale_price))")
      .order("sold_at", { ascending: false })
      .limit(limit);
    if (user.role === "operator") query = query.eq("created_by", user.id).eq("is_deleted", false);
    if (status === "deleted") query = query.eq("is_deleted", true);
    else {
      query = query.eq("is_deleted", false);
      if (status && ["completed", "cancelled"].includes(status)) query = query.eq("status", status);
    }
    if (payment) query = query.eq("payment_method", payment);
    if (location) query = query.eq("stock_location_id", location);
    if (from) query = query.gte("sold_at", `${from}T00:00:00-03:00`);
    if (to) query = query.lte("sold_at", `${to}T23:59:59.999-03:00`);
    if (search) {
      if (/^[0-9a-f-]{36}$/i.test(search)) query = query.eq("id", search);
      else query = query.ilike("customer_name", `%${search.replace(/[%_,.()]/g, "")}%`);
    }
    const { data, error } = await query;
    if (error) throw error;
    return ok(data ?? []);
  } catch (error) { return routeError(error); }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser("sales:create");
    const parsed = saleSchema.safeParse(await request.json());
    if (!parsed.success) return fail("Confira os dados da venda.", 422, parsed.error.flatten());
    const { data, error } = await adminDb().rpc("register_sale_v3", {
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
      p_user_id: user.id,
      p_idempotency_key: request.headers.get("x-idempotency-key"),
    });
    if (error) throw error;
    return ok({ id: data }, 201);
  } catch (error) { return routeError(error); }
}
