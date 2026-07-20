import { fail, ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";
import { locationSchema } from "../schema";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    await requireUser("products:manage");
    const { id } = await context.params;
    const parsed = locationSchema.safeParse(await request.json());
    if (!parsed.success) return fail("Informe um nome válido para o estoque.", 422, parsed.error.flatten());

    const { data, error } = await adminDb()
      .from("stock_locations")
      .update({
        name: parsed.data.name,
        description: parsed.data.description || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("is_active", true)
      .select()
      .single();

    if (error) throw error;
    if (!data) return fail("Estoque não encontrado.", 404);
    return ok(data);
  } catch (error) {
    return routeError(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    await requireUser("products:manage");
    const { id } = await context.params;

    const { data: levels, error: levelError } = await adminDb()
      .from("stock_levels")
      .select("quantity")
      .eq("stock_location_id", id);
    if (levelError) throw levelError;

    const total = (levels ?? []).reduce((sum, row) => sum + Number(row.quantity || 0), 0);
    if (total > 0) return fail("Zere todos os produtos deste estoque antes de excluí-lo.", 409);

    const { data, error } = await adminDb()
      .from("stock_locations")
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("is_active", true)
      .select("id")
      .single();

    if (error) throw error;
    if (!data) return fail("Estoque não encontrado.", 404);
    return ok({ success: true });
  } catch (error) {
    return routeError(error);
  }
}
