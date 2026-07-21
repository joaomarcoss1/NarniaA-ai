import { redirect } from "next/navigation";
import { UserManager } from "@/components/UserManager";
import { can } from "@/lib/permissions";
import { getSessionUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const user = await getSessionUser();
  if (!user || !can(user.role, "users:manage")) redirect("/");
  return <UserManager />;
}
