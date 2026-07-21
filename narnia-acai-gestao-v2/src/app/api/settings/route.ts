import { audit } from "@/lib/audit";
import { fail, ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { getSettings, saveSettings } from "@/lib/settings";
import { settingsSchema } from "@/lib/validation";

export async function GET() {
  try {
    await requireUser("settings:manage");
    return ok(await getSettings());
  } catch (error) { return routeError(error); }
}

export async function PUT(request: Request) {
  try {
    const user = await requireUser("settings:manage");
    const parsed = settingsSchema.safeParse(await request.json());
    if (!parsed.success) return fail("Confira as configurações informadas.", 422, parsed.error.flatten());
    const before = await getSettings();
    const saved = await saveSettings(parsed.data, user.id);
    await audit({ userId: user.id, action: "update", entityType: "app_settings", newData: saved, oldData: before });
    return ok(saved);
  } catch (error) { return routeError(error); }
}
