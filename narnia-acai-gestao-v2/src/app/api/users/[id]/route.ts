import { z } from "zod";
import { audit } from "@/lib/audit";
import { fail, ok, routeError } from "@/lib/http";
import { hashPin, normalizeName, requireUser, revokeUserSessions } from "@/lib/session";
import { isWeakPin } from "@/lib/auth-utils";
import { adminDb } from "@/lib/supabase";
import { pinSchema } from "@/lib/validation";

const schema = z.object({
  display_name: z.string().trim().min(2).max(120).optional(),
  role: z.enum(["admin", "operator"]).optional(),
  is_active: z.boolean().optional(),
  pin: pinSchema.optional(),
  revoke_sessions: z.boolean().optional(),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireUser("users:manage");
    const { id } = await params;
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return fail("Confira os dados do usuário.", 422, parsed.error.flatten());
    if (parsed.data.pin && isWeakPin(parsed.data.pin)) return fail("Escolha um PIN menos previsível.", 422);
    const db = adminDb();
    const { data: before, error: readError } = await db.from("app_users").select("id,display_name,role,is_active").eq("id", id).single();
    if (readError) throw readError;

    const disablingAdmin = before.role === "admin" && before.is_active && (parsed.data.is_active === false || parsed.data.role === "operator");
    if (disablingAdmin) {
      const { count } = await db.from("app_users").select("id", { count: "exact", head: true }).eq("role", "admin").eq("is_active", true);
      if ((count ?? 0) <= 1) return fail("Não é possível desativar ou rebaixar o último administrador ativo.", 409);
    }

    const update: Record<string, unknown> = {};
    if (parsed.data.display_name !== undefined) {
      update.display_name = parsed.data.display_name;
      update.normalized_name = normalizeName(parsed.data.display_name);
    }
    if (parsed.data.role !== undefined) update.role = parsed.data.role;
    if (parsed.data.is_active !== undefined) update.is_active = parsed.data.is_active;
    if (parsed.data.pin !== undefined) update.pin_hash = hashPin(parsed.data.pin);

    let result = before;
    if (Object.keys(update).length) {
      const { data, error } = await db.from("app_users").update(update).eq("id", id).select("id,display_name,role,is_active,last_login_at,created_at").single();
      if (error) throw error;
      result = data;
    }
    if (parsed.data.revoke_sessions || parsed.data.is_active === false || parsed.data.pin) await revokeUserSessions(id);
    await audit({ userId: actor.id, action: "update", entityType: "app_user", entityId: id, oldData: before, newData: { ...result, pin_changed: Boolean(parsed.data.pin), sessions_revoked: Boolean(parsed.data.revoke_sessions) } });
    return ok(result);
  } catch (error) { return routeError(error); }
}
