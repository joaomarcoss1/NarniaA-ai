import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { adminDb } from "./supabase";
import type { SessionUser } from "./types";
import { can, type Permission } from "./permissions";
import { getSettings } from "./settings";
export { normalizeName, hashPin, verifyPin, isWeakPin } from "./auth-utils";

const COOKIE = "narnia_session";
const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

export async function createSession(userId: string) {
  const token = crypto.randomBytes(32).toString("base64url");
  const requestHeaders = await headers();
  const settings = await getSettings();
  const maxAge = settings.security.session_hours * 60 * 60;
  const { error } = await adminDb().from("app_sessions").insert({
    user_id: userId,
    token_hash: hashToken(token),
    expires_at: new Date(Date.now() + maxAge * 1000).toISOString(),
    user_agent: requestHeaders.get("user-agent"),
    ip_address: requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
  });
  if (error) throw error;
  const cookieStore = await cookies();
  cookieStore.set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  });
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const db = adminDb();
  const { data, error } = await db
    .from("app_sessions")
    .select("id,user_id,expires_at,revoked_at,app_users!inner(id,display_name,role,is_active)")
    .eq("token_hash", hashToken(token))
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (error || !data) return null;
  const user = data.app_users as unknown as {
    id: string;
    display_name: string;
    role: "admin" | "operator";
    is_active: boolean;
  };
  if (!user?.is_active) return null;
  void db.from("app_sessions").update({ last_seen_at: new Date().toISOString() }).eq("id", data.id);
  return { id: user.id, displayName: user.display_name, role: user.role };
}

export async function requireUser(permission?: Permission) {
  const user = await getSessionUser();
  if (!user) throw new Error("UNAUTHORIZED");
  if (permission && !can(user.role, permission)) throw new Error("FORBIDDEN");
  return user;
}

export async function revokeUserSessions(userId: string) {
  const { error } = await adminDb()
    .from("app_sessions")
    .update({ revoked_at: new Date().toISOString() })
    .eq("user_id", userId)
    .is("revoked_at", null);
  if (error) throw error;
}

export async function logout() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE)?.value;
  if (token) {
    await adminDb().from("app_sessions").update({ revoked_at: new Date().toISOString() }).eq("token_hash", hashToken(token));
  }
  cookieStore.delete(COOKIE);
}
