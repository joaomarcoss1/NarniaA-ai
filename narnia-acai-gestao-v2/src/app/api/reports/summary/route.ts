import { NextRequest } from "next/server";
import { ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  try {
    await requireUser("reports:view");
    const start = req.nextUrl.searchParams.get("start");
    const end = req.nextUrl.searchParams.get("end");
    if (!start || !end) throw new Error("Período inválido");

    const from = new Date(`${start}T00:00:00-03:00`).toISOString();
    const to = new Date(`${end}T23:59:59.999-03:00`).toISOString();
    const db = adminDb();

    const [{ data: sales, error: salesError }, { data: expenses, error: expensesError }] = await Promise.all([
      db.from("sales")
        .select("id,net_amount,gross_amount,discount_amount,status,sold_at,sale_items(quantity,subtotal,total_cost,products(name))")
        .gte("sold_at", from).lte("sold_at", to),
      db.from("expenses")
        .select("id,amount,status,expense_date")
        .gte("expense_date", from).lte("expense_date", to),
    ]);
    if (salesError) throw salesError;
    if (expensesError) throw expensesError;

    const completed = (sales || []).filter((sale) => sale.status === "completed");
    const activeExpenses = (expenses || []).filter((expense) => expense.status === "active");
    const revenue = completed.reduce((sum, sale) => sum + Number(sale.net_amount), 0);
    const discount = completed.reduce((sum, sale) => sum + Number(sale.discount_amount), 0);
    const costs = completed.flatMap((sale) => sale.sale_items || [])
      .reduce((sum, item) => sum + Number(item.total_cost), 0);
    const expenseTotal = activeExpenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
    const productMap = new Map<string, { name: string; quantity: number; revenue: number }>();
    completed.flatMap((sale) => sale.sale_items || []).forEach((item) => {
      const product = Array.isArray(item.products) ? item.products[0] : item.products;
      const name = product?.name || "Produto";
      const current = productMap.get(name) || { name, quantity: 0, revenue: 0 };
      current.quantity += Number(item.quantity);
      current.revenue += Number(item.subtotal);
      productMap.set(name, current);
    });

    return ok({
      period: { start, end },
      salesCount: completed.length,
      revenue,
      discount,
      costs,
      expenses: expenseTotal,
      profit: revenue - costs - expenseTotal,
      averageTicket: completed.length ? revenue / completed.length : 0,
      topProducts: [...productMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5),
    });
  } catch (error) {
    return routeError(error);
  }
}
