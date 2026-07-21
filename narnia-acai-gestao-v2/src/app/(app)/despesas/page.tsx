import { ExpenseManager } from "@/components/ExpenseManager";
import { getSessionUser } from "@/lib/session";

export default async function ExpensesPage() {
  const user = await getSessionUser();
  return <ExpenseManager isAdmin={user?.role === "admin"} />;
}
