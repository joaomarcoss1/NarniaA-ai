import { z } from "zod";
import { audit } from "@/lib/audit";
import { fail, ok, routeError } from "@/lib/http";
import { hashPin, normalizeName, requireUser } from "@/lib/session";
import { isWeakPin } from "@/lib/auth-utils";
import { adminDb } from "@/lib/supabase";
import { pinSchema } from "@/lib/validation";

const createSchema = z.object({
  display_name: z.string().trim().min(2).max(120),
  role: z.enum(["admin", "operator"]).default("operator"),
  pin: pinSchema,
});

export async function GET() {
  try {
    await requireUser("users:manage");
    const { data, error } = await adminDb()
      .from("app_users")
      .select("id,display_name,role,is_active,last_login_at,created_at")
      .order("is_active", { ascending: false })
      .order("display_name");
    if (error) throw error;
    return ok(data ?? []);
  } catch (error) { return routeError(error); }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser("users:manage");
    const parsed = createSchema.safeParse(await request.json());
    if (!parsed.success) return fail("Confira o nome, a função e o PIN.", 422, parsed.error.flatten());
    const { pin, ...values } = parsed.data;
    if (isWeakPin(pin)) return fail("Escolha um PIN menos previsível.", 422);
    const { data, error } = await adminDb().from("app_users").insert({
      ...values,
      normalized_name: normalizeName(values.display_name),
      pin_hash: hashPin(pin),
      created_by: user.id,
    }).select("id,display_name,role,is_active,last_login_at,created_at").single();
    if (error) throw error;
    await audit({ userId: user.id, action: "create", entityType: "app_user", entityId: data.id, newData: { display_name: data.display_name, role: data.role } });
    return ok(data, 201);
  } catch (error) { return routeError(error); }
}
