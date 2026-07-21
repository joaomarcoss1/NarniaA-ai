import { audit } from "@/lib/audit";
import { ok, routeError } from "@/lib/http";
import { getSessionUser, logout } from "@/lib/session";

export async function POST() {
  try {
    const user = await getSessionUser();
    await logout();
    if (user) await audit({ userId: user.id, action: "logout", entityType: "session", entityId: user.id });
    return ok({ ok: true });
  } catch (error) {
    return routeError(error);
  }
}
