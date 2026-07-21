import { ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";

export async function GET() {
  try {
    await requireUser("stock:view");
    const { data, error } = await adminDb()
      .from("low_stock_alerts")
      .select("id,current_quantity,min_quantity,opened_at,products!inner(id,name,flavor,size_label,is_active),stock_locations!inner(id,name,is_active)")
      .eq("status", "open")
      .eq("products.is_active", true)
      .eq("stock_locations.is_active", true)
      .gt("min_quantity", 0)
      .order("current_quantity", { ascending: true })
      .order("opened_at", { ascending: false });
    if (error) throw error;
    return ok(data ?? []);
  } catch (error) {
    return routeError(error);
  }
}
