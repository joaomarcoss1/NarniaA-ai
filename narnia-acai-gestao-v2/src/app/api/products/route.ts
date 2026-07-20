import { z } from "zod";
import { fail, ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";

export const productSchema = z.object({
  name: z.string().trim().min(2).max(120),
  flavor: z.string().trim().max(80).nullable().optional(),
  size_label: z.string().trim().max(40).nullable().optional(),
  current_cost: z.coerce.number().finite().min(0),
  sale_price: z.coerce.number().finite().min(0),
  default_min_stock: z.coerce.number().finite().min(0).default(0),
});

export async function GET() {
  try {
    await requireUser();
    const { data, error } = await adminDb()
      .from("products")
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
    const parsed = productSchema.safeParse(await request.json());
    if (!parsed.success) return fail("Confira os campos do produto.", 422, parsed.error.flatten());

    const payload = {
      ...parsed.data,
      flavor: parsed.data.flavor || null,
      size_label: parsed.data.size_label || null,
      unit: "unit",
      created_by: user.id,
    };
    const { data, error } = await adminDb().from("products").insert(payload).select().single();
    if (error) throw error;
    return ok(data, 201);
  } catch (error) {
    return routeError(error);
  }
}
