import { redirect } from "next/navigation";
import { SettingsManager } from "@/components/SettingsManager";
import { can } from "@/lib/permissions";
import { getSessionUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await getSessionUser();
  if (!user || !can(user.role, "settings:manage")) redirect("/");
  return <SettingsManager />;
}
