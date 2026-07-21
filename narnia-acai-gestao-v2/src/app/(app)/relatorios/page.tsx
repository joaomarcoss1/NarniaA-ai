import { redirect } from "next/navigation";
import { ReportsManager } from "@/components/ReportsManager";
import { can } from "@/lib/permissions";
import { getSessionUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const user = await getSessionUser();
  if (!user || !can(user.role, "reports:view")) redirect("/");
  return <ReportsManager />;
}
