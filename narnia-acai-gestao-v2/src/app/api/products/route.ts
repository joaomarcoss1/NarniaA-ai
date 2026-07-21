import { audit } from "@/lib/audit";
import { fail, ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";
import { productSchema } from "@/lib/validation";

const normalizePart = (value: unknown) => String(value ?? "").trim().toLocaleLowerCase("pt-BR");

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const includeInactive = new URL(request.url).searchParams.get("include_inactive") === "true" && user.role === "admin";
    const columns = user.role === "admin"
      ? "id,name,category,flavor,size_label,unit,internal_code,barcode,current_cost,sale_price,default_min_stock,image_url,notes,is_active,created_at,updated_at"
      : "id,name,category,flavor,size_label,unit,internal_code,barcode,sale_price,default_min_stock,image_url,is_active";
    let query = adminDb().from("products").select(columns).order("name", { ascending: true });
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
    const parsed = productSchema.safeParse(await request.json());
    if (!parsed.success) return fail("Confira os campos do produto.", 422, parsed.error.flatten());
    const db = adminDb();
    const { data: possibleDuplicates, error: duplicateError } = await db.from("products").select("id,name,flavor,size_label").ilike("name", parsed.data.name);
    if (duplicateError) throw duplicateError;
    const duplicate = (possibleDuplicates ?? []).some((item) =>
      normalizePart(item.name) === normalizePart(parsed.data.name) &&
      normalizePart(item.flavor) === normalizePart(parsed.data.flavor) &&
      normalizePart(item.size_label) === normalizePart(parsed.data.size_label));
    if (duplicate) return fail("Já existe um produto com o mesmo nome, sabor e tamanho.", 409);
    const payload: Record<string, unknown> = {
      ...parsed.data,
      category: parsed.data.category || null,
      flavor: parsed.data.flavor || null,
      size_label: parsed.data.size_label || null,
      barcode: parsed.data.barcode || null,
      image_url: parsed.data.image_url || null,
      notes: parsed.data.notes || null,
      created_by: user.id,
    };
    if (!parsed.data.internal_code) delete payload.internal_code;
    const { data, error } = await db.from("products").insert(payload).select().single();
    if (error) throw error;
    await audit({ userId: user.id, action: "create", entityType: "product", entityId: data.id, newData: data });
    return ok(data, 201);
  } catch (error) {
    return routeError(error);
  }
}
