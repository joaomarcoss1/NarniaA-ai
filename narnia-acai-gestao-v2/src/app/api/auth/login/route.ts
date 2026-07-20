import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/supabase";
import { createSession, normalizeName } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const name = String(form.get("name") ?? "");
    const normalized = normalizeName(name);

    if (normalized.length < 2) {
      return NextResponse.redirect(new URL("/login?erro=nome", req.url), 303);
    }

    const { data, error } = await adminDb()
      .from("app_users")
      .select("id,is_active")
      .eq("normalized_name", normalized)
      .maybeSingle();

    if (error) {
      console.error("[auth/login] lookup failed", error);
      return NextResponse.redirect(new URL("/login?erro=servidor", req.url), 303);
    }

    if (!data?.is_active) {
      return NextResponse.redirect(new URL("/login?erro=acesso", req.url), 303);
    }

    await createSession(data.id);

    const { error: updateError } = await adminDb()
      .from("app_users")
      .update({ last_login_at: new Date().toISOString() })
      .eq("id", data.id);

    if (updateError) console.error("[auth/login] last_login_at", updateError);

    return NextResponse.redirect(new URL("/", req.url), 303);
  } catch (error) {
    console.error("[auth/login]", error);
    return NextResponse.redirect(new URL("/login?erro=servidor", req.url), 303);
  }
}
