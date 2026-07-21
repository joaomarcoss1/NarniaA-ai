import { ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";

export async function GET(request: Request) {
  try {
    await requireUser("audit:view");
    const url = new URL(request.url);
    const action = url.searchParams.get("action");
    const entity = url.searchParams.get("entity_type");
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    let query = adminDb().from("audit_logs")
      .select("id,action,entity_type,entity_id,created_at,old_data,new_data,ip_address,user_agent,app_users(display_name)")
      .order("created_at", { ascending: false }).limit(500);
    if (action) query = query.eq("action", action);
    if (entity) query = query.eq("entity_type", entity);
    if (from) query = query.gte("created_at", `${from}T00:00:00-03:00`);
    if (to) query = query.lte("created_at", `${to}T23:59:59.999-03:00`);
    const { data, error } = await query;
    if (error) throw error;
    return ok(data ?? []);
  } catch (error) { return routeError(error); }
}
