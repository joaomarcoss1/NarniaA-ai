import { ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";

export async function GET(request: Request) {
  try {
    await requireUser("stock:view");
    const url = new URL(request.url);
    const locationId = url.searchParams.get("location_id");
    const includeZero = url.searchParams.get("include_zero") === "true";
    let query = adminDb().from("stock_levels")
      .select("id,quantity,min_quantity,updated_at,products!inner(id,name,flavor,size_label,unit,default_min_stock,is_active),stock_locations!inner(id,name,is_active)")
      .eq("products.is_active", true).eq("stock_locations.is_active", true)
      .order("quantity", { ascending: true });
    if (!includeZero) query = query.gt("quantity", 0);
    if (locationId) query = query.eq("stock_location_id", locationId);
    const { data, error } = await query;
    if (error) throw error;
    return ok(data ?? []);
  } catch (error) { return routeError(error); }
}
