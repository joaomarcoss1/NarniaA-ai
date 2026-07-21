import "server-only";
import { headers } from "next/headers";
import { adminDb } from "./supabase";

export async function audit(params: {
  userId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  oldData?: unknown;
  newData?: unknown;
}) {
  const requestHeaders = await headers();
  const { error } = await adminDb().from("audit_logs").insert({
    user_id: params.userId ?? null,
    action: params.action,
    entity_type: params.entityType,
    entity_id: params.entityId ?? null,
    old_data: params.oldData ?? null,
    new_data: params.newData ?? null,
    user_agent: requestHeaders.get("user-agent"),
    ip_address: requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
  });
  if (error) console.error("[audit]", error);
}
