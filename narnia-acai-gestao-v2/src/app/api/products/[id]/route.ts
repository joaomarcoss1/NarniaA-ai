import { fail, ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";
import { productSchema } from "../schema";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    await requireUser("products:manage");
    const { id } = await context.params;
    const parsed = productSchema.safeParse(await request.json());
    if (!parsed.success) return fail("Confira os campos do produto.", 422, parsed.error.flatten());

    const { data, error } = await adminDb()
      .from("products")
      .update({
        ...parsed.data,
        flavor: parsed.data.flavor || null,
        size_label: parsed.data.size_label || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("is_active", true)
      .select()
      .single();

    if (error) throw error;
    if (!data) return fail("Produto não encontrado.", 404);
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
      .eq("product_id", id);
    if (levelError) throw levelError;

    const total = (levels ?? []).reduce((sum, row) => sum + Number(row.quantity || 0), 0);
    if (total > 0) {
      return fail("Zere o saldo deste produto em todos os estoques antes de excluí-lo.", 409);
    }

    const { data, error } = await adminDb()
      .from("products")
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("is_active", true)
      .select("id")
      .single();

    if (error) throw error;
    if (!data) return fail("Produto não encontrado.", 404);
    return ok({ success: true });
  } catch (error) {
    return routeError(error);
  }
}
