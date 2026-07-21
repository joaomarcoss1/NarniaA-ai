import { z } from "zod";
import { audit } from "@/lib/audit";
import { fail, ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";
import { productSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };
const normalizePart = (value: unknown) => String(value ?? "").trim().toLocaleLowerCase("pt-BR");

export async function PATCH(request: Request, context: Context) {
  try {
    const user = await requireUser("products:manage");
    const { id } = await context.params;
    const parsed = productSchema.partial().extend({ is_active: z.boolean().optional() }).safeParse(await request.json());
    if (!parsed.success) return fail("Confira os campos do produto.", 422, parsed.error.flatten());
    const db = adminDb();
    const { data: before, error: beforeError } = await db.from("products").select("*").eq("id", id).single();
    if (beforeError) throw beforeError;
    const candidate = {
      name: parsed.data.name ?? before.name,
      flavor: parsed.data.flavor === undefined ? before.flavor : parsed.data.flavor,
      size_label: parsed.data.size_label === undefined ? before.size_label : parsed.data.size_label,
    };
    const { data: possibleDuplicates, error: duplicateError } = await db.from("products").select("id,name,flavor,size_label").neq("id", id).ilike("name", candidate.name);
    if (duplicateError) throw duplicateError;
    const duplicate = (possibleDuplicates ?? []).some((item) =>
      normalizePart(item.name) === normalizePart(candidate.name) &&
      normalizePart(item.flavor) === normalizePart(candidate.flavor) &&
      normalizePart(item.size_label) === normalizePart(candidate.size_label));
    if (duplicate) return fail("Já existe outro produto com o mesmo nome, sabor e tamanho.", 409);
    const values = { ...parsed.data } as Record<string, unknown>;
    for (const key of ["category", "flavor", "size_label", "barcode", "image_url", "notes", "internal_code"]) {
      if (key in values && !values[key]) values[key] = null;
    }
    const { data, error } = await db.from("products").update({ ...values, updated_at: new Date().toISOString() }).eq("id", id).select().single();
    if (error) throw error;
    if (Number(before.current_cost) !== Number(data.current_cost) || Number(before.sale_price) !== Number(data.sale_price)) {
      await db.from("product_price_history").insert({
        product_id: id,
        previous_cost: before.current_cost,
        new_cost: data.current_cost,
        previous_price: before.sale_price,
        new_price: data.sale_price,
        changed_by: user.id,
      });
    }
    await audit({ userId: user.id, action: parsed.data.is_active === true ? "reactivate" : "update", entityType: "product", entityId: id, oldData: before, newData: data });
    return ok(data);
  } catch (error) {
    return routeError(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const user = await requireUser("products:manage");
    const { id } = await context.params;
    const db = adminDb();
    const { data: levels, error: levelError } = await db.from("stock_levels").select("quantity").eq("product_id", id);
    if (levelError) throw levelError;
    const total = (levels ?? []).reduce((sum, row) => sum + Number(row.quantity || 0), 0);
    if (total > 0) return fail("Zere o saldo deste produto em todos os estoques antes de arquivá-lo.", 409);
    const { data: before } = await db.from("products").select("*").eq("id", id).single();
    const { data, error } = await db.from("products").update({ is_active: false, updated_at: new Date().toISOString() }).eq("id", id).eq("is_active", true).select("id").single();
    if (error) throw error;
    await audit({ userId: user.id, action: "archive", entityType: "product", entityId: id, oldData: before, newData: { is_active: false } });
    return ok(data);
  } catch (error) {
    return routeError(error);
  }
}
