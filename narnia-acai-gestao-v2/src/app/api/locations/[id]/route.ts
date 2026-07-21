import { z } from "zod";
import { audit } from "@/lib/audit";
import { fail, ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";
import { locationSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const user = await requireUser("products:manage");
    const { id } = await context.params;
    const parsed = locationSchema.partial().extend({ is_active: z.boolean().optional() }).safeParse(await request.json());
    if (!parsed.success) return fail("Informe os dados válidos do estoque.", 422, parsed.error.flatten());
    const db = adminDb();
    const { data: before, error: beforeError } = await db.from("stock_locations").select("*").eq("id", id).single();
    if (beforeError) throw beforeError;
    if (parsed.data.name) {
      const { data: names, error: namesError } = await db.from("stock_locations").select("id,name").neq("id", id);
      if (namesError) throw namesError;
      if ((names ?? []).some((item) => item.name.trim().toLocaleLowerCase("pt-BR") === parsed.data.name!.trim().toLocaleLowerCase("pt-BR"))) {
        return fail("Já existe um estoque com esse nome.", 409);
      }
    }
    const values: Record<string, unknown> = { ...parsed.data, updated_at: new Date().toISOString() };
    for (const key of ["description", "address"]) if (key in values && !values[key]) values[key] = null;
    const { data, error } = await db.from("stock_locations").update(values).eq("id", id).select().single();
    if (error) throw error;
    await audit({ userId: user.id, action: parsed.data.is_active === true ? "reactivate" : "update", entityType: "stock_location", entityId: id, oldData: before, newData: data });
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
    const { data: levels, error: levelError } = await db.from("stock_levels").select("quantity").eq("stock_location_id", id);
    if (levelError) throw levelError;
    const total = (levels ?? []).reduce((sum, row) => sum + Number(row.quantity || 0), 0);
    if (total > 0) return fail("Zere ou transfira todos os produtos deste estoque antes de arquivá-lo.", 409);
    const { data: before } = await db.from("stock_locations").select("*").eq("id", id).single();
    const { data, error } = await db.from("stock_locations").update({ is_active: false, updated_at: new Date().toISOString() }).eq("id", id).eq("is_active", true).select().single();
    if (error) throw error;
    await audit({ userId: user.id, action: "archive", entityType: "stock_location", entityId: id, oldData: before, newData: data });
    return ok(data);
  } catch (error) {
    return routeError(error);
  }
}
