import { audit } from "@/lib/audit";
import { fail, ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";
import { locationSchema } from "@/lib/validation";

export async function GET(request: Request) {
  try {
    const user = await requireUser("stock:view");
    const includeInactive = new URL(request.url).searchParams.get("include_inactive") === "true" && user.role === "admin";
    let query = adminDb().from("stock_locations").select("id,name,description,address,is_active,created_at,updated_at").order("name", { ascending: true });
    if (!includeInactive) query = query.eq("is_active", true);
    const { data, error } = await query;
    if (error) throw error;
    return ok(data ?? []);
  } catch (error) {
    return routeError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser("products:manage");
    const parsed = locationSchema.safeParse(await request.json());
    if (!parsed.success) return fail("Informe os dados válidos do estoque.", 422, parsed.error.flatten());
    const db = adminDb();
    const { data: names, error: namesError } = await db.from("stock_locations").select("id,name");
    if (namesError) throw namesError;
    if ((names ?? []).some((item) => item.name.trim().toLocaleLowerCase("pt-BR") === parsed.data.name.trim().toLocaleLowerCase("pt-BR"))) {
      return fail("Já existe um estoque com esse nome.", 409);
    }
    const { data, error } = await db.from("stock_locations").insert({
      name: parsed.data.name,
      description: parsed.data.description || null,
      address: parsed.data.address || null,
      created_by: user.id,
    }).select().single();
    if (error) throw error;
    await audit({ userId: user.id, action: "create", entityType: "stock_location", entityId: data.id, newData: data });
    return ok(data, 201);
  } catch (error) {
    return routeError(error);
  }
}
