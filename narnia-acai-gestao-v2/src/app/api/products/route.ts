import { fail, ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";
import { productSchema } from "./schema";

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
