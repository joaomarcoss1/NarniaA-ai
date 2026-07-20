import { ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";

export async function GET(req: Request) {
  try {
    await requireUser("stock:view");
    const url = new URL(req.url);
    const locationId = url.searchParams.get("location_id");
    let query = adminDb()
      .from("stock_levels")
      .select("id,quantity,min_quantity,updated_at,products(id,name,flavor,size_label,unit,default_min_stock,is_active),stock_locations(id,name)")
      .order("updated_at", { ascending: false });
    if (locationId) query = query.eq("stock_location_id", locationId);
    const { data, error } = await query;
    if (error) throw error;
    return ok(data);
  } catch (error) {
    return routeError(error);
  }
}
