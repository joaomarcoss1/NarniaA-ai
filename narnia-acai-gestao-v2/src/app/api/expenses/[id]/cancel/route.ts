import { z } from "zod";
import { fail, ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";

const schema = z.object({ reason: z.string().trim().min(3).max(300) });
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser("expenses:cancel");
    const { id } = await params;
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return fail("Informe o motivo do cancelamento.", 422);
    const { data, error } = await adminDb().rpc("cancel_expense_v1", { p_expense_id: id, p_reason: parsed.data.reason, p_user_id: user.id });
    if (error) throw error;
    return ok({ id: data });
  } catch (error) { return routeError(error); }
}
