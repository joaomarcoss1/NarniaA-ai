import "server-only";
import { adminDb } from "./supabase";
import { settingsSchema, type AppSettings } from "./validation";

export const DEFAULT_SETTINGS: AppSettings = {
  company: {
    name: "Nárnia Açaí",
    phone: "",
    address: "",
    document: "",
    receipt_message: "Obrigado pela preferência! 💜",
  },
  operation: {
    timezone: "America/Fortaleza",
    currency: "BRL",
    operator_discount_limit: 10,
    default_delivery_fee: 0,
    default_min_stock: 0,
  },
  security: {
    session_hours: 12,
    max_login_attempts: 5,
    lock_minutes: 15,
  },
};

export async function getSettings(): Promise<AppSettings> {
  const { data, error } = await adminDb()
    .from("app_settings")
    .select("setting_value")
    .eq("setting_key", "application")
    .maybeSingle();
  if (error) {
    console.error("[settings] read", error);
    return DEFAULT_SETTINGS;
  }
  const parsed = settingsSchema.safeParse(data?.setting_value ?? DEFAULT_SETTINGS);
  return parsed.success ? parsed.data : DEFAULT_SETTINGS;
}

export async function saveSettings(value: AppSettings, userId: string) {
  const parsed = settingsSchema.parse(value);
  const { error } = await adminDb().from("app_settings").upsert(
    {
      setting_key: "application",
      setting_value: parsed,
      updated_by: userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "setting_key" },
  );
  if (error) throw error;
  return parsed;
}
