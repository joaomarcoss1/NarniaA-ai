import { SalesManager } from "@/components/SalesManager";
import { getSessionUser } from "@/lib/session";

export default async function SalesPage() {
  const user = await getSessionUser();
  return <SalesManager isAdmin={user?.role === "admin"} />;
}
