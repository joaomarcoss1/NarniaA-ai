import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/supabase";
import { createSession, normalizeName, verifyPin } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { audit } from "@/lib/audit";
import { pinSchema } from "@/lib/validation";

export const runtime = "nodejs";

function redirect(req: NextRequest, error: string) {
  return NextResponse.redirect(new URL(`/login?erro=${encodeURIComponent(error)}`, req.url), 303);
}

export async function POST(req: NextRequest) {
  const requestHeaders = await import("next/headers").then(({ headers }) => headers());
  const ip = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  let normalized = "";
  try {
    const form = await req.formData();
    normalized = normalizeName(String(form.get("name") ?? ""));
    const pin = String(form.get("pin") ?? "");
    if (normalized.length < 2) return redirect(req, "nome");
    if (!pinSchema.safeParse(pin).success) return redirect(req, "pin");

    const settings = await getSettings();
    const since = new Date(Date.now() - settings.security.lock_minutes * 60_000).toISOString();
    const { count } = await adminDb()
      .from("auth_login_attempts")
      .select("id", { count: "exact", head: true })
      .eq("ip_address", ip)
      .eq("normalized_name", normalized)
      .eq("success", false)
      .gte("attempted_at", since);
    if ((count ?? 0) >= settings.security.max_login_attempts) {
      await audit({ action: "login_blocked", entityType: "authentication", newData: { normalized_name: normalized } });
      return redirect(req, "bloqueado");
    }

    const { data, error } = await adminDb()
      .from("app_users")
      .select("id,is_active,pin_hash,display_name")
      .eq("normalized_name", normalized)
      .maybeSingle();
    if (error) throw error;

    const valid = Boolean(data?.is_active && verifyPin(pin, data.pin_hash));
    if (valid) {
      await adminDb().from("auth_login_attempts").delete()
        .eq("ip_address", ip).eq("normalized_name", normalized).eq("success", false);
    }
    await adminDb().from("auth_login_attempts").insert({
      normalized_name: normalized,
      ip_address: ip,
      success: valid,
      user_id: valid ? data?.id : null,
    });

    if (!data?.is_active) {
      await audit({ action: "login_failed", entityType: "authentication", newData: { reason: "inactive_or_unknown", normalized_name: normalized } });
      return redirect(req, "acesso");
    }
    if (!data.pin_hash) return redirect(req, "sem-pin");
    if (!valid) {
      await audit({ userId: data.id, action: "login_failed", entityType: "authentication", entityId: data.id, newData: { reason: "invalid_pin" } });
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
