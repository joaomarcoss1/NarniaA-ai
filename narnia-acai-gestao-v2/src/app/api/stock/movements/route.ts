import { ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";

export async function GET(request: Request) {
  try {
    await requireUser("stock:view");
    const url = new URL(request.url);
    const product = url.searchParams.get("product_id");
    const location = url.searchParams.get("location_id");
    const type = url.searchParams.get("type");
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    let query = adminDb().from("stock_movements")
      .select("id,movement_type,quantity,quantity_before,quantity_after,description,reference_type,reference_id,transfer_group_id,created_at,products(name,flavor,size_label),stock_locations(name),app_users(display_name)")
      .order("created_at", { ascending: false }).limit(250);
    if (product) query = query.eq("product_id", product);
    if (location) query = query.eq("stock_location_id", location);
    if (type) query = query.eq("movement_type", type);
    if (from) query = query.gte("created_at", `${from}T00:00:00-03:00`);
    if (to) query = query.lte("created_at", `${to}T23:59:59.999-03:00`);
    const { data, error } = await query;
    if (error) throw error;
    return ok(data ?? []);
  } catch (error) { return routeError(error); }
}
