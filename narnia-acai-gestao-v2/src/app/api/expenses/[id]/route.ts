import { z } from "zod";
import { audit } from "@/lib/audit";
import { fail, ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";
import { expenseSchema } from "@/lib/validation";

const deleteSchema = z.object({ reason: z.string().trim().min(3).max(300) });

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser("expenses:edit");
    const { id } = await params;
    const parsed = expenseSchema.partial().safeParse(await request.json());
    if (!parsed.success) return fail("Confira os dados da despesa.", 422, parsed.error.flatten());
    if (Object.keys(parsed.data).length === 0) return fail("Nenhuma alteração foi informada.", 422);

    const db = adminDb();
    const { data: before, error: beforeError } = await db
      .from("expenses")
      .select("*")
      .eq("id", id)
      .eq("status", "active")
      .eq("is_deleted", false)
      .single();
    if (beforeError) throw beforeError;

    const values: Record<string, unknown> = { ...parsed.data };
    if (values.stock_location_id === "") values.stock_location_id = null;
    if (values.receipt_url === "") values.receipt_url = null;

    const { data, error } = await db
      .from("expenses")
      .update(values)
      .eq("id", id)
      .eq("status", "active")
      .eq("is_deleted", false)
      .select()
      .single();
    if (error) throw error;

    await audit({
      userId: user.id,
      action: "update",
      entityType: "expense",
      entityId: id,
      oldData: before,
      newData: data,
    });
    return ok(data);
  } catch (error) {
    return routeError(error);
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser("expenses:delete");
    const { id } = await params;
    const parsed = deleteSchema.safeParse(await request.json());
    if (!parsed.success) return fail("Informe o motivo da exclusão.", 422, parsed.error.flatten());

    const { data, error } = await adminDb().rpc("delete_expense_v1", {
      p_expense_id: id,
      p_reason: parsed.data.reason,
      p_user_id: user.id,
    });
    if (error) throw error;
    return ok({ id: data });
  } catch (error) {
    return routeError(error);
  }
}
