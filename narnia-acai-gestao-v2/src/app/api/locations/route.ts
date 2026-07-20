import { z } from "zod";
import { fail, ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";

export const locationSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(160).nullable().optional(),
});

export async function GET() {
  try {
    await requireUser("stock:view");
    const { data, error } = await adminDb()
      .from("stock_locations")
      .select("*")
      .eq("is_active", true)
      .order("name", { ascending: true });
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
    if (!parsed.success) return fail("Informe um nome válido para o estoque.", 422, parsed.error.flatten());

    const { data, error } = await adminDb()
      .from("stock_locations")
      .insert({
        name: parsed.data.name,
        description: parsed.data.description || null,
        created_by: user.id,
      })
      .select()
      .single();
    if (error) throw error;
    return ok(data, 201);
  } catch (error) {
    return routeError(error);
  }
}
