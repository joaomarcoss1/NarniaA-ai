import { audit } from "@/lib/audit";
import { fail, ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";
import { expenseSchema } from "@/lib/validation";

export async function GET(request: Request) {
  try {
    const user = await requireUser("expenses:view");
    const url = new URL(request.url);
    const status = url.searchParams.get("status") || "active";
    const category = url.searchParams.get("category");
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    let query = adminDb().from("expenses")
      .select("id,stock_location_id,description,category,amount,payment_method,expense_date,notes,receipt_url,supplier,status,is_deleted,deleted_at,deletion_reason,cancelled_at,cancellation_reason,app_users!expenses_created_by_fkey(display_name),stock_locations(name)")
      .order("expense_date", { ascending: false }).limit(250);
    if (status === "deleted" && user.role === "admin") query = query.eq("is_deleted", true);
    else {
      query = query.eq("is_deleted", false);
      if (["active", "cancelled"].includes(status)) query = query.eq("status", status);
    }
    if (category) query = query.eq("category", category);
    if (from) query = query.gte("expense_date", `${from}T00:00:00-03:00`);
    if (to) query = query.lte("expense_date", `${to}T23:59:59.999-03:00`);
    const { data, error } = await query;
    if (error) throw error;
    return ok(data ?? []);
  } catch (error) { return routeError(error); }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser("expenses:create");
    const parsed = expenseSchema.safeParse(await request.json());
    if (!parsed.success) return fail("Confira os dados da despesa.", 422, parsed.error.flatten());
    const values = parsed.data;
    const { data, error } = await adminDb().from("expenses").insert({
      description: values.description,
      category: values.category,
      amount: values.amount,
      payment_method: values.payment_method,
      expense_date: values.expense_date || new Date().toISOString(),
      stock_location_id: values.stock_location_id || null,
      supplier: values.supplier || null,
      notes: values.notes || null,
      receipt_url: values.receipt_url || null,
      created_by: user.id,
    }).select().single();
    if (error) throw error;
    await audit({ userId: user.id, action: "create", entityType: "expense", entityId: data.id, newData: data });
    return ok(data, 201);
  } catch (error) { return routeError(error); }
}
