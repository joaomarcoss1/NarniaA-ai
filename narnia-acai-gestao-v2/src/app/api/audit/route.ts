import { ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";

export async function GET() {
  try {
    await requireUser("audit:view");
    const { data, error } = await adminDb()
      .from("audit_logs")
      .select("id,action,entity_type,entity_id,created_at,old_data,new_data,app_users(display_name)")
      .order("created_at", { ascending: false })
      .limit(250);
    if (error) throw error;
    return ok(data);
  } catch (error) {
    return routeError(error);
  }
}
