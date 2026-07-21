import { NextRequest, NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { createSession, normalizeName } from "@/lib/session";
import { adminDb } from "@/lib/supabase";

export const runtime = "nodejs";

function redirect(req: NextRequest, error: string) {
  return NextResponse.redirect(new URL(`/login?erro=${encodeURIComponent(error)}`, req.url), 303);
}

export async function POST(req: NextRequest) {
  let normalized = "";
  try {
    const form = await req.formData();
    normalized = normalizeName(String(form.get("name") ?? ""));
    if (normalized.length < 2) return redirect(req, "nome");

    const { data, error } = await adminDb()
      .from("app_users")
      .select("id,is_active,display_name")
      .eq("normalized_name", normalized)
      .maybeSingle();
    if (error) throw error;

    if (!data?.is_active) {
      await audit({
        action: "login_failed",
        entityType: "authentication",
        newData: { reason: "inactive_or_unknown", normalized_name: normalized },
      });
      return redirect(req, "acesso");
    }

    await createSession(data.id);
    await adminDb().from("app_users").update({ last_login_at: new Date().toISOString() }).eq("id", data.id);
    await audit({ userId: data.id, action: "login", entityType: "authentication", entityId: data.id });
    return NextResponse.redirect(new URL("/", req.url), 303);
  } catch (error) {
    console.error("[auth/login]", error);
    await audit({ action: "login_error", entityType: "authentication", newData: { normalized_name: normalized } });
    return redirect(req, "servidor");
  }
}
