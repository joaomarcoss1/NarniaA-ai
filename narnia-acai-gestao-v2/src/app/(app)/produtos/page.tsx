import { redirect } from "next/navigation";
import { ProductManager } from "@/components/ProductManager";
import { can } from "@/lib/permissions";
import { getSessionUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ProductsPage() {
  const user = await getSessionUser();
  if (!user || !can(user.role, "products:manage")) redirect("/");
  return <ProductManager />;
}
